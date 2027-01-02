// Every car from the front and the back, in the garage. For scripts/shot.mjs.
const ids = await k(() => Object.keys(window.kerbline.useGame.getState().save.garage));
await k(() => window.kerbline.useGame.getState().go("garage"));
await page.waitForTimeout(300);
await page.addStyleTag({ content: ".screen, aside { visibility: hidden !important }" });
for (const id of ids) {
  await k((b) => window.kerbline.useGame.getState().selectCar(b), id);
  for (const [name, focus] of [["front", "car"], ["rear", "rear"]]) {
    await k((f) => window.kerbline.garage(f), focus);
    await page.waitForTimeout(60);
    await frames(2, 0.6);
    await frames(8, 0.25);
    await shot(`${id}-${name}`);
  }
}
