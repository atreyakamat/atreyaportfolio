// Garage picture for scripts/shot.mjs.
await k(() => window.kerbline.useGame.getState().go("garage"));
await page.waitForTimeout(400);
await frames(60);
await shot("6-garage");
