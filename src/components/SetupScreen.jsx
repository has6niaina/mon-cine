import { useState, useEffect, useRef } from "react";
import { useTranslation, Trans } from "react-i18next";
import { APP_NAME, ORIGINAL_NAME, ORIGINAL_REPO } from "../config";
import { AppLogo, PlayIcon } from "./Icons";

const TMDB_BASE = "https://api.themoviedb.org/3";

async function validateToken(token) {
  // Step 1: Can we reach TMDB at all?
  try {
    const pingRes = await fetch(`${TMDB_BASE}/configuration`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(7000),
    });

    // TMDB is reachable — now check the response
    if (pingRes.status === 401) {
      return { ok: false, reason: "invalid_token" };
    }
    if (pingRes.status === 403) {
      return { ok: false, reason: "forbidden" };
    }
    if (!pingRes.ok) {
      return { ok: false, reason: "tmdb_error", status: pingRes.status };
    }

    // Step 2: Run a real content request to confirm full API access
    const testRes = await fetch(`${TMDB_BASE}/trending/movie/week`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(7000),
    });
    if (!testRes.ok) {
      return { ok: false, reason: "api_error", status: testRes.status };
    }

    return { ok: true };
  } catch (err) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return { ok: false, reason: "timeout" };
    }
    // Network failure — TMDB not reachable
    return { ok: false, reason: "unreachable" };
  }
}

const ERRORS = {
  invalid_token: "invalidToken",
  forbidden: "forbidden",
  timeout: "timeout",
  unreachable: "unreachable",
};

const Link = ({ href, children }) => (
  <a className="apikey-link" href={href} target="_blank" rel="noreferrer">
    {children}
  </a>
);

export default function SetupScreen({ onSave, onSkip }) {
  const { t } = useTranslation();
  const [key, setKey] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState(null); // { reason, status }
  const inputRef = useRef(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
    return () => clearTimeout(id);
  }, []);

  const handleSubmit = async () => {
    const token = key.trim();
    if (!token) return;
    setChecking(true);
    setError(null);
    const result = await validateToken(token);
    setChecking(false);
    if (result.ok) {
      onSave(token);
    } else {
      setError(result);
    }
  };

  return (
    <div className="apikey-modal">
      <div className="apikey-box">
        <div className="apikey-logo">
          <AppLogo />
        </div>
        <h1 className="apikey-title">{APP_NAME.toUpperCase()}</h1>
        <p className="apikey-sub">
          <Trans
            i18nKey="setup.intro"
            components={{
              strong: <strong />,
              em: <em />,
              br: <br />,
              settingsLink: <Link href="https://www.themoviedb.org/settings/api" />,
              guideLink: (
                <Link href="https://developer.themoviedb.org/docs/getting-started" />
              ),
            }}
          />
        </p>
        <input
          className={`apikey-input${error ? " apikey-input-error" : ""}`}
          placeholder={t("setup.tokenPlaceholder")}
          aria-label={t("setup.tokenPlaceholder")}
          autoComplete="off"
          spellCheck={false}
          value={key}
          onChange={(e) => {
            setKey(e.target.value);
            setError(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && !checking && handleSubmit()}
          ref={inputRef}
          disabled={checking}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={{
            borderColor: error ? "#f44336" : focused ? "var(--red)" : undefined,
          }}
        />

        {error && (
          <div className="apikey-error-box">
            <div className="apikey-error-title">
              ⚠ {t(`setup.errors.${ERRORS[error.reason] || "unexpected"}.title`)}
            </div>
            <div className="apikey-error-body">
              {ERRORS[error.reason]
                ? t(`setup.errors.${ERRORS[error.reason]}.body`)
                : t(
                    error.status
                      ? "setup.errors.unexpected.bodyWithStatus"
                      : "setup.errors.unexpected.body",
                    { status: error.status },
                  )}
            </div>
          </div>
        )}

        <button
          className="btn btn-primary"
          style={{
            width: "100%",
            justifyContent: "center",
            padding: "13px",
            marginTop: error ? 0 : undefined,
          }}
          onClick={handleSubmit}
          disabled={!key.trim() || checking}
        >
          {checking ? (
            <>
              <span className="apikey-spinner" /> {t("setup.checking")}
            </>
          ) : (
            <>
              <PlayIcon /> {t("setup.letsGo")}
            </>
          )}
        </button>

        {onSkip && (
          <button
            onClick={onSkip}
            style={{
              marginTop: 14,
              background: "none",
              border: "none",
              color: "var(--text3)",
              fontSize: 13,
              cursor: "pointer",
              padding: "6px 0",
              width: "100%",
              textAlign: "center",
              transition: "color 0.2s",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = "var(--text2)")}
            onMouseLeave={(e) => (e.currentTarget.style.color = "var(--text3)")}
          >
            {t("setup.skip")}
          </button>
        )}
        <p className="apikey-credit">
          <Trans
            i18nKey="about.based"
            values={{ original: ORIGINAL_NAME }}
            components={{ repo: <Link href={ORIGINAL_REPO} /> }}
          />
        </p>
      </div>
    </div>
  );
}
