import { Trans, useTranslation } from "react-i18next";
import { SOURCE_URL } from "../config";

const externalLink = (href) => (
  <a className="about-link" href={href} target="_blank" rel="noreferrer" />
);

export default function GettingStartedGuide() {
  const { t } = useTranslation();
  return (
    <details className="getting-started-guide">
      <summary>{t("guide.title")}</summary>
      <ol>
        <li>
          <Trans i18nKey="guide.account" components={{ signup: externalLink("https://www.themoviedb.org/signup") }} />
        </li>
        <li>
          <Trans i18nKey="guide.token" components={{ api: externalLink("https://www.themoviedb.org/settings/api"), strong: <strong /> }} />
        </li>
        <li>{t("guide.paste")}</li>
        <li>{t("guide.explore")}</li>
      </ol>
      <p>
        <Trans i18nKey="guide.install" components={{ readme: externalLink(`${SOURCE_URL}#installation`) }} />
      </p>
    </details>
  );
}
