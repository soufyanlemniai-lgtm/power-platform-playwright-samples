// Copyright (c) Microsoft Corporation.
// Licensed under the MIT license.

import { randomUUID } from 'node:crypto';
import type { Locator, Page } from '@playwright/test';
import { executeInFormContext } from 'power-platform-playwright-toolkit';
import { test as base, expect } from '../../../fixtures/mda.fixtures';

const ENTITY_NAME = 'etn_section';
const TYPE_ATTRIBUTE = 'etn_type_section';
const FORM_ID = '8348873c-fa12-4c1f-bfd4-2cd6bae5c396';
const EXISTING_TYPES = [
  { value: 789910000, label: 'Section principale' },
  { value: 789910001, label: 'Unité décentralisée' },
  { value: 789910002, label: 'Antenne' },
  { value: 789910003, label: 'Autre' },
];

interface ChoiceOption {
  Value: number;
  Label: {
    LocalizedLabels: { LanguageCode: number; Label: string }[];
  };
}

interface SectionSnapshot {
  etn_name: string;
  etn_type_section: number;
  modifiedon: string;
}

interface SectionXrm {
  Page: {
    data: { save(): Promise<void> };
  };
  Utility: {
    getGlobalContext(): { userSettings: { languageId: number } };
  };
  WebApi: {
    createRecord(entity: string, data: Record<string, string | number>): Promise<{ id: string }>;
    retrieveRecord(entity: string, id: string, options: string): Promise<SectionSnapshot>;
    deleteRecord(entity: string, id: string): Promise<unknown>;
  };
}

const test = base.extend<{
  sectionRecords: { create(name: string, type: number): Promise<string> };
}>({
  sectionRecords: [
    async ({ page, modelDrivenApp }, use) => {
      const createdIds: string[] = [];
      const create = async (name: string, type: number) => {
        const allowedOrigin = process.env.INES_E2E_WRITE_ORIGIN;
        if (!allowedOrigin) {
          throw new Error('INES_E2E_WRITE_ORIGIN must explicitly authorize the test environment.');
        }
        const configuredOrigin = new URL(modelDrivenApp.getBaseAppUrl()).origin;
        expect(allowedOrigin, 'Authorize exactly the configured app origin').toBe(configuredOrigin);
        expect(new URL(page.url()).origin, 'Do not write after a cross-origin redirect').toBe(
          allowedOrigin
        );
        const id = await page.evaluate(
          async ({ entity, name, type }) => {
            const Xrm = (window as Window & { Xrm?: SectionXrm }).Xrm;
            if (!Xrm) {
              throw new Error('Xrm object not available');
            }
            const result = await Xrm.WebApi.createRecord(entity, {
              etn_name: name,
              etn_type_section: type,
            });
            return result.id;
          },
          { entity: ENTITY_NAME, name, type }
        );
        createdIds.push(id);
        return id;
      };

      try {
        await use({ create });
      } finally {
        const results = await Promise.allSettled(
          createdIds.map((id) =>
            page.evaluate(
              async ({ entity, id }) => {
                const Xrm = (window as Window & { Xrm?: SectionXrm }).Xrm;
                if (!Xrm) {
                  throw new Error('Xrm object not available');
                }
                await Xrm.WebApi.deleteRecord(entity, id);
              },
              { entity: ENTITY_NAME, id }
            )
          )
        );
        const failures = results.flatMap((result, index) =>
          result.status === 'rejected' ? [`${createdIds[index]}: ${String(result.reason)}`] : []
        );
        expect(failures, 'Temporary Section cleanup failed; remove the listed IDs').toEqual([]);
      }
    },
    { timeout: 60000 },
  ],
});

async function getTypeOptions(page: Page): Promise<ChoiceOption[]> {
  return page.evaluate(async (optionSetName) => {
    // Global choice translations are not exposed by Xrm.WebApi record methods.
    const response = await fetch(
      `/api/data/v9.2/GlobalOptionSetDefinitions(Name='${optionSetName}')`,
      { headers: { Accept: 'application/json' } }
    );
    if (!response.ok) {
      throw new Error(
        `Cannot read Section type metadata (${response.status}): ${await response.text()}`
      );
    }
    const metadata: { Options: ChoiceOption[] } = await response.json();
    if (!Array.isArray(metadata.Options)) {
      throw new Error('Section type metadata does not contain an Options array.');
    }
    return metadata.Options;
  }, TYPE_ATTRIBUTE);
}

function getLabel(option: ChoiceOption, language: number): string {
  const labels = option.Label.LocalizedLabels.filter((label) => label.LanguageCode === language);
  expect(labels, `Choice ${option.Value} must have exactly one label for LCID ${language}`).toHaveLength(
    1
  );
  return labels[0].Label;
}

function getAutonomousOption(options: ChoiceOption[]): ChoiceOption {
  const matches = options.filter((option) =>
    option.Label.LocalizedLabels.some(
      (label) => label.LanguageCode === 1036 && label.Label === 'Autonome'
    )
  );
  expect(matches, 'Exactly one Autonome choice must be published').toHaveLength(1);
  const autonomous = matches[0];
  expect(getLabel(autonomous, 1033)).toBe('Autonomous');
  expect(Number.isInteger(autonomous.Value)).toBe(true);
  expect(EXISTING_TYPES.map((option) => option.value)).not.toContain(autonomous.Value);
  return autonomous;
}

async function getUiLanguage(page: Page): Promise<number> {
  const language = await executeInFormContext(
    page,
    (Xrm: SectionXrm) => Xrm.Utility.getGlobalContext().userSettings.languageId
  );
  expect([1036, 1033], 'Use a French or English INES test user').toContain(language);
  return language;
}

async function expectAvailableChoices(control: Locator, options: { value: number; label: string }[]) {
  await expect(control).toBeVisible();
  await expect(control).toBeEnabled();
  if (await control.evaluate((element) => element.tagName === 'SELECT')) {
    for (const option of options) {
      await expect(control.locator(`option[value="${option.value}"]`)).toHaveText(option.label);
    }
  } else {
    await control.click();
    for (const option of options) {
      await expect(
        control.page().getByRole('option', { name: option.label, exact: true })
      ).toBeVisible();
    }
    await control.press('Escape');
  }
}

async function selectChoice(control: Locator, option: ChoiceOption, language: number) {
  const label = getLabel(option, language);
  if (await control.evaluate((element) => element.tagName === 'SELECT')) {
    await control.selectOption({ label });
  } else {
    await control.click();
    await control.page().getByRole('option', { name: label, exact: true }).click();
  }
}

async function readSection(page: Page, id: string): Promise<SectionSnapshot> {
  return page.evaluate(
    ({ entity, id }) => {
      const Xrm = (window as Window & { Xrm?: SectionXrm }).Xrm;
      if (!Xrm) {
        throw new Error('Xrm object not available');
      }
      return Xrm.WebApi.retrieveRecord(entity, id, '?$select=etn_name,etn_type_section,modifiedon');
    },
    { entity: ENTITY_NAME, id }
  );
}

test.describe('INES - US 1186 - Type de section Autonome', () => {
  test.use({ modelDrivenAppName: 'INES 2.0' });

  test('AC1/AC3 - publishes FR/EN labels and preserves existing choices', async ({
    page,
    modelDrivenApp,
  }) => {
    await modelDrivenApp.navigateToFormView(ENTITY_NAME, { formId: FORM_ID });
    const form = await modelDrivenApp.form.getContext();
    expect(form.entityName).toBe(ENTITY_NAME);
    expect(form.entityId, 'The read-only scenario must remain an unsaved draft').toBe('');
    expect(form.attributeNames).toContain(TYPE_ATTRIBUTE);
    const options = await getTypeOptions(page);
    const autonomous = getAutonomousOption(options);
    for (const existing of EXISTING_TYPES) {
      const matches = options.filter((option) => option.Value === existing.value);
      expect(matches, `Existing code ${existing.value} must be preserved`).toHaveLength(1);
      for (const language of [1036, 1033]) {
        expect(getLabel(matches[0], language)).toBe(existing.label);
      }
    }
    const language = await getUiLanguage(page);
    await expectAvailableChoices(
      page.locator(`[data-id="${TYPE_ATTRIBUTE}.fieldControl-option-set-select"]`),
      [...EXISTING_TYPES, { value: autonomous.Value, label: getLabel(autonomous, language) }]
    );
  });

  test('AC2/AC3 - saves Autonome, reopens it and leaves another section unchanged', async ({
    page,
    modelDrivenApp,
    sectionRecords,
  }) => {
    test.skip(
      !process.env.INES_E2E_WRITE_ORIGIN,
      'Set INES_E2E_WRITE_ORIGIN to explicitly authorize temporary record creation and deletion.'
    );
    test.setTimeout(180000);
    await modelDrivenApp.navigateToFormView(ENTITY_NAME, { formId: FORM_ID });
    await modelDrivenApp.form.getContext();
    const autonomous = getAutonomousOption(await getTypeOptions(page));
    const language = await getUiLanguage(page);
    const runId = randomUUID();
    const sectionId = await sectionRecords.create(`US1186-${runId}`, EXISTING_TYPES[0].value);
    const sentinelId = await sectionRecords.create(`US1186-control-${runId}`, EXISTING_TYPES[2].value);
    const sentinelBefore = await readSection(page, sentinelId);

    await test.step('Open a section and select Autonome in the actual choice control', async () => {
      await modelDrivenApp.navigateToFormView(ENTITY_NAME, {
        formId: FORM_ID,
        recordId: sectionId,
      });
      await modelDrivenApp.form.getContext();
      expect(await modelDrivenApp.form.getAttribute(TYPE_ATTRIBUTE)).toBe(EXISTING_TYPES[0].value);
      await selectChoice(
        page.locator(`[data-id="${TYPE_ATTRIBUTE}.fieldControl-option-set-select"]`),
        autonomous,
        language
      );
      await expect
        .poll(() => modelDrivenApp.form.getAttribute(TYPE_ATTRIBUTE))
        .toBe(autonomous.Value);
    });

    await test.step('Save and verify the persisted value in Dataverse', async () => {
      // Await the native save promise so server validation errors fail the test immediately.
      await executeInFormContext(page, (Xrm: SectionXrm) => Xrm.Page.data.save());
      await expect
        .poll(async () => (await readSection(page, sectionId)).etn_type_section, { timeout: 30000 })
        .toBe(autonomous.Value);
    });

    await test.step('Reopen the section and verify its localized selected value', async () => {
      await modelDrivenApp.navigateToFormView(ENTITY_NAME, {
        formId: FORM_ID,
        recordId: sectionId,
      });
      await modelDrivenApp.form.getContext();
      expect(await modelDrivenApp.form.getAttribute(TYPE_ATTRIBUTE)).toBe(autonomous.Value);
      const control = page.locator(`[data-id="${TYPE_ATTRIBUTE}.fieldControl-option-set-select"]`);
      await expect(control).toBeVisible();
      if (await control.evaluate((element) => element.tagName === 'SELECT')) {
        await expect(control.locator('option:checked')).toHaveText(getLabel(autonomous, language));
      } else {
        await expect(control).toHaveText(getLabel(autonomous, language));
      }
    });

    await test.step('Verify the control section was not modified', async () => {
      expect(await readSection(page, sentinelId)).toEqual(sentinelBefore);
    });
  });
});
