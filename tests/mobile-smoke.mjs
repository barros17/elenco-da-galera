import { chromium } from "playwright";
import { join } from "node:path";

const viewports = [
  { width: 320, height: 640 },
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 768, height: 900 },
  { width: 1280, height: 900 },
];
const baseUrl = process.env.MOBILE_BASE_URL ?? "http://127.0.0.1:4173";
const configuredScreens = process.env.MOBILE_SMOKE_SCREENS
  ? JSON.parse(process.env.MOBILE_SMOKE_SCREENS)
  : [{ name: "login", url: baseUrl }];
const beforeDir = new URL("../docs/screens/before/", import.meta.url);
const afterDir = new URL("../docs/screens/after/", import.meta.url);
await import("node:fs/promises").then(async ({ mkdir }) => {
  await mkdir(beforeDir, { recursive: true });
  await mkdir(afterDir, { recursive: true });
});

const browser = await chromium.launch({ headless: true });
const failures = [];
try {
  for (const viewport of viewports) {
    for (const screen of configuredScreens) {
      const page = await browser.newPage({ viewport });
      await page.goto(screen.url, { waitUntil: "networkidle" });
      const result = await page.evaluate(() => {
        const isVisible = (element) => {
          const style = getComputedStyle(element);
          const bounds = element.getBoundingClientRect();
          return (
            style.visibility !== "hidden" &&
            style.display !== "none" &&
            bounds.width > 0 &&
            bounds.height > 0
          );
        };
        const intersects = (a, b) =>
          a.left < b.right - 1 &&
          a.right > b.left + 1 &&
          a.top < b.bottom - 1 &&
          a.bottom > b.top + 1;
        const right = window.innerWidth;
        const overflowing = [...document.querySelectorAll("body *")].filter((element) => {
          const style = getComputedStyle(element);
          const insideScrollable =
            element.parentElement && getComputedStyle(element.parentElement).overflowX === "auto";
          return (
            !insideScrollable &&
            style.position !== "fixed" &&
            element.getBoundingClientRect().right > right + 1
          );
        });
        const attendanceRows = [...document.querySelectorAll('[data-testid="attendance-row"]')];
        const attendanceOverflow = attendanceRows.filter((row) => {
          const container = row.parentElement?.getBoundingClientRect();
          const bounds = row.getBoundingClientRect();
          const player = row
            .querySelector('[data-testid="attendance-player"]')
            ?.getBoundingClientRect();
          const status = row
            .querySelector('[data-testid="attendance-status"]')
            ?.getBoundingClientRect();
          return (
            !container ||
            !player ||
            bounds.width > container.width + 1 ||
            player.width <= 0 ||
            (status && status.width <= 0) ||
            bounds.right > container.right + 1
          );
        });
        const interactive = [...document.querySelectorAll("button, a[href], [role=button]")].filter(
          isVisible,
        );
        const bounds = interactive.map((element) => ({
          element,
          bounds: element.getBoundingClientRect(),
        }));
        const tooSmall =
          window.innerWidth < 768
            ? bounds.filter(({ bounds: rect }) => rect.width < 44 || rect.height < 44)
            : [];
        const overlaps = [];
        for (let index = 0; index < bounds.length; index += 1) {
          for (let other = index + 1; other < bounds.length; other += 1) {
            if (intersects(bounds[index].bounds, bounds[other].bounds)) {
              overlaps.push([bounds[index].element.tagName, bounds[other].element.tagName]);
            }
          }
        }
        const clipped = bounds.filter(
          ({ bounds: rect }) =>
            rect.left < -1 ||
            rect.right > window.innerWidth + 1 ||
            rect.top < -1 ||
            rect.bottom > window.innerHeight + 1,
        );
        const rows = [];
        for (const item of bounds) {
          const row = rows.find((candidate) => Math.abs(candidate.top - item.bounds.top) <= 4);
          if (row) row.items.push(item.bounds);
          else rows.push({ top: item.bounds.top, items: [item.bounds] });
        }
        const unevenRows = rows.filter(
          ({ items }) =>
            items.length > 1 &&
            Math.max(...items.map((rect) => rect.height)) -
              Math.min(...items.map((rect) => rect.height)) >
              1,
        );
        return {
          scrollWidth: document.documentElement.scrollWidth,
          overflowing: overflowing.length,
          attendanceRows: attendanceRows.length,
          attendanceOverflow: attendanceOverflow.length,
          interactive: interactive.length,
          tooSmall: tooSmall.length,
          tooSmallDetails: tooSmall.map(({ element, bounds: rect }) => ({
            tag: element.tagName,
            text: element.textContent?.trim().slice(0, 60),
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          })),
          overlaps: overlaps.length,
          clipped: clipped.length,
          unevenRows: unevenRows.length,
        };
      });
      await import("node:fs/promises").then(({ mkdir }) =>
        mkdir(new URL(`${viewport.width}/`, beforeDir), { recursive: true }),
      );
      await import("node:fs/promises").then(({ mkdir }) =>
        mkdir(new URL(`${viewport.width}/`, afterDir), { recursive: true }),
      );
      await page.screenshot({
        path: join(
          process.cwd(),
          "docs",
          "screens",
          "before",
          String(viewport.width),
          `${screen.name}.png`,
        ),
        fullPage: true,
      });
      await page.screenshot({
        path: join(
          process.cwd(),
          "docs",
          "screens",
          "after",
          String(viewport.width),
          `${screen.name}.png`,
        ),
        fullPage: true,
      });
      if (
        result.scrollWidth > viewport.width ||
        result.overflowing > 0 ||
        result.attendanceOverflow > 0 ||
        result.tooSmall > 0 ||
        result.overlaps > 0 ||
        result.clipped > 0 ||
        result.unevenRows > 0
      ) {
        failures.push(`${screen.name} ${viewport.width}px: ${JSON.stringify(result)}`);
      }
      await page.close();
    }
  }
} finally {
  await browser.close();
}
if (failures.length > 0) throw new Error(`auditoria falhou:\n${failures.join("\n")}`);
