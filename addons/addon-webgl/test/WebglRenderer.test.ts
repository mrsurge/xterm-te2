/**
 * Copyright (c) 2019 The xterm.js authors. All rights reserved.
 * @license MIT
 */

import test, { expect } from '@playwright/test';
import { ISharedRendererTestContext, injectSharedRendererTests, injectSharedRendererTestsStandalone } from '../../../test/playwright/SharedRendererTests';
import { ITestContext, createTestContext, openTerminal } from '../../../test/playwright/TestUtils';
import { platform } from 'os';

let ctx: ITestContext;
const ctxWrapper: ISharedRendererTestContext = { value: undefined } as any;
test.beforeAll(async ({ browser }) => {
  ctx = await createTestContext(browser);
  await openTerminal(ctx);
  ctxWrapper.value = ctx;
  await ctx.page.evaluate(`
    try {
      window.addon = new window.WebglAddon(true);
      window.term.loadAddon(window.addon);
    } catch (e) {}
  `);
});
test.afterAll(async () => await ctx.page.close());

test.describe('WebGL Renderer Integration Tests', async () => {
  // HACK: webgl2 is often not supported in headless firefox on Linux
  // https://github.com/microsoft/playwright/issues/11566
  // also disable safari due to #5852
  if (platform() === 'linux') {
    test.skip(({ browserName }) => browserName === 'firefox' || browserName === 'webkit');
  }

  test('keeps the glyph atlas across grid-only resizes', async () => {
    const retained = await ctx.page.evaluate(`(() => {
      const { term, addon } = window;
      const { cols, rows } = term;
      const atlas = addon.textureAtlas;
      try {
        term.resize(cols + 5, rows + 2);
        return !!atlas && addon.textureAtlas === atlas;
      } finally {
        term.resize(cols, rows);
      }
    })()`);
    expect(retained).toBe(true);
  });

  injectSharedRendererTests(ctxWrapper);
  injectSharedRendererTestsStandalone(ctxWrapper, async () => {
    await ctx.page.evaluate(`
      try {
        window.addon = new window.WebglAddon(true);
        window.term.loadAddon(window.addon);
      } catch (e) {}
    `);
  });
});
