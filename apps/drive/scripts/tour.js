// Picture tour used by scripts/shot.mjs: race start, street, harbour, flyover.
await k(() => window.kerbline.useGame.getState().play("race"));
await page.waitForTimeout(300);
const go = async (s, name, orbit) => {
  await k(([s, o]) => { const K = window.kerbline; K.autopilot(s); K.orbit(...(o ?? [null])); }, [s, orbit]);
  await frames(30);
  await shot(name);
};
await go(5, "1-street");
await go(3, "2-car", [35, 6, 1.4]);
await go(18, "3-later");
await go(10, "4-harbour");
await go(16, "5-flyover");
