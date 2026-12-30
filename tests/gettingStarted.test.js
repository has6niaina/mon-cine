import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import GettingStartedGuide from "../src/components/GettingStartedGuide";
import { APP_VERSION, SOURCE_URL } from "../src/config";
import en from "../src/locales/en.json";
import fr from "../src/locales/fr.json";
import packageInfo from "../package.json";

describe("Mon Ciné getting started guide", () => {
  it.each([["en", en], ["fr", fr]])("renders the %s guide with working links", async (language, translation) => {
    const i18n = createInstance();
    await i18n.use(initReactI18next).init({
      lng: language,
      resources: { [language]: { translation } },
      interpolation: { escapeValue: false },
    });
    const html = renderToStaticMarkup(createElement(
      I18nextProvider,
      { i18n },
      createElement(GettingStartedGuide),
    ));
    expect(html).toContain(translation.guide.title);
    expect(html).toContain('href="https://www.themoviedb.org/signup"');
    expect(html).toContain('href="https://www.themoviedb.org/settings/api"');
    expect(html).toContain(`href="${SOURCE_URL}#installation"`);
    expect(html).not.toContain("guide.");
  });

  it("keeps the displayed release version in sync with the package", () => {
    expect(APP_VERSION).toBe(packageInfo.version);
  });
});
