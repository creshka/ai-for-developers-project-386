import { chromium, type Browser } from "playwright";
import { test, expect, beforeAll, afterAll } from "vitest";
import { createWebApp } from "./app.ts";

const app = createWebApp();
let browser: Browser;
let url: string;

beforeAll(async () => {
  url = await app.listen({ port: 0, host: "127.0.0.1" });
  browser = await chromium.launch();
});

afterAll(async () => {
  await Promise.all([browser?.close(), app.close()]);
});

test("прямая ссылка на запись открывается, неизвестный путь возвращает 404", async () => {
  const response = await fetch(url + "/booking");
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/html");
  expect((await fetch(url + "/unknown")).status).toBe(404);
});

test("гость открывает главную Slotly и переходит к записи", async () => {
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.getByRole("heading", { name: "Договориться о звонке проще, чем кажется." }).waitFor();
  for (const name of ["Без регистрации", "На 14 дней вперёд", "Без накладок"]) {
    await page.getByRole("heading", { name }).waitFor();
  }
  await page.getByRole("link", { name: "Записаться на звонок" }).first().click();
  expect(page.url()).toBe(url + "/booking");
  await page.getByRole("heading", { name: "Типы встреч" }).waitFor();
  await page.getByRole("link", { name: "На главную", exact: true }).click();
  expect(page.url()).toBe(url + "/");
  await page.getByRole("link", { name: "Записаться", exact: true }).press("Enter");
  await page.getByRole("heading", { name: "Типы встреч" }).waitFor();
  await page.close();
}, 15000);

test("гость пробует выбрать время без записи и читает три шага на телефоне", async () => {
  const page = await browser.newPage({
    viewport: { width: 360, height: 800 },
    reducedMotion: "reduce",
    hasTouch: true,
  });
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.getByRole("radio", { name: "14:30" }).check();
  expect(await page.getByRole("radio", { name: "14:30" }).isChecked()).toBe(true);
  expect(page.url()).toBe(url + "/");
  expect(await page.locator('a[href="/booking"]').count()).toBe(3);
  await page.getByRole("link", { name: "Как это работает" }).click();
  expect(page.url()).toBe(url + "/#how");
  expect(await page.getByRole("listitem").count()).toBe(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("link", { name: "Записаться на звонок" }).last().click();
  await page.reload();
  await page.getByText("Типы встреч").waitFor();
  await page.close();
}, 15000);

test("на странице записи видны все данные типов встреч из API", async () => {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(2000);
  const types = await (await fetch(url + "/api/event-types")).json();
  await page.goto(url + "/booking");
  for (const type of types) {
    const item = page.getByRole("listitem").filter({ hasText: type.title });
    await item.getByText(type.title, { exact: true }).waitFor();
    expect(await item.innerText()).toContain(type.description);
    expect(await item.innerText()).toContain(type.durationMinutes + " мин");
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.close();
});

test("гость видит пояснение в пустом каталоге", async () => {
  const empty = createWebApp({ seed: false });
  try {
    const address = await empty.listen({ port: 0, host: "127.0.0.1" });
    const page = await browser.newPage();
    await page.goto(address + "/booking");
    await page.getByText("Пока нет типов встреч. Загляните позже.").waitFor({ timeout: 2000 });
    await page.close();
  } finally {
    await empty.close();
  }
});

test("владелец создаёт тип встречи, который появляется у гостя", async () => {
  const empty = createWebApp({ seed: false });
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.setDefaultTimeout(2000);
  try {
    const address = await empty.listen({ port: 0, host: "127.0.0.1" });
    await page.goto(address + "/admin");
    await page.getByText("Пока нет типов встреч.").waitFor();
    await page.getByRole("button", { name: "Создать тип встречи" }).click();
    await page.getByText("Введите название.").waitFor();
    await page.getByText("Добавьте описание.").waitFor();
    await page.getByLabel("Название").fill("Код-ревью");
    await page.getByLabel("Описание").fill("Обсудим ваш код");
    await page.getByLabel("Длительность").selectOption("45");
    await page.getByRole("button", { name: "Создать тип встречи" }).click();
    await page.getByRole("listitem").filter({ hasText: "Код-ревью" }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.getByRole("link", { name: "Каталог гостя" }).click();
    expect(page.url()).toBe(address + "/booking");
    const item = page.getByRole("listitem").filter({ hasText: "Код-ревью" });
    await item.getByText("Обсудим ваш код").waitFor();
    expect(await item.innerText()).toContain("45 мин");
  } finally {
    await Promise.all([page.close(), empty.close()]);
  }
}, 15000);
