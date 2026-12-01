// Renders tools/icon.svg at 512px with a transparent background.
export default async function (page) {
  await page.viewport(512, 512);
  await page.goto("/icon.svg", 1500);
  await page.shot('icon512', { transparent: true });
}
