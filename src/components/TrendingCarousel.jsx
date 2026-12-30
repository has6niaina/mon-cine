import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import { useTranslation } from "react-i18next";
import i18n from "../i18n";
import { imgUrl, isAnimeContent } from "../utils/api";
import { usePlayableKind } from "../utils/playable";
import { getCarouselDots, getCarouselSlots } from "../utils/carouselLayout";
import { registerCarouselFocus } from "../utils/carouselFocus";
import { StarIcon, ChevronLeftIcon, ChevronRightIcon } from "./Icons";

// ── Sub-components ────────────────────────────────────────────────────────────

const RatingBadge = memo(function RatingBadge({ cert, restricted }) {
  const { t } = useTranslation();
  if (!cert) return null;
  return (
    <span
      className={`carousel-rating-badge${restricted ? " carousel-rating-badge--restricted" : ""}`}
      title={restricted ? t("trending.ageRestricted") : t("trending.rated", { cert })}
    >
      {cert}
    </span>
  );
});

const CarouselSlot = memo(function CarouselSlot({
  item,
  index,
  offset,
  onSelect,
  onFocus,
  wrapped,
  ageRating,
  restricted,
  isAnime,
  plays, // "free" | "own" | null
}) {
  const { t } = useTranslation();
  const isCenter = offset === 0;
  const abs = Math.abs(offset);
  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").slice(0, 4);
  const poster = imgUrl(item.poster_path, "w342");

  const scale = isCenter ? 1 : abs === 1 ? 0.75 : 0.54;
  const opacity = isCenter ? 1 : abs === 1 ? 0.65 : 0.35;
  const buffered = Math.abs(offset) > 2;

  // Stable date comparison — avoids new Date() on every render by caching today
  const rawDate = item.release_date || item.first_air_date;
  const isUnreleased = useMemo(() => {
    if (!rawDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return new Date(rawDate) > today;
  }, [rawDate]);

  const releaseLabel = useMemo(
    () =>
      rawDate
        ? new Date(rawDate).toLocaleDateString(i18n.language, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : null,
    [rawDate],
  );

  return (
    <div
      className={`carousel-item${isCenter ? " carousel-item--active" : ""}${buffered ? " carousel-item--buffered" : ""}${wrapped ? " carousel-item--wrapped" : ""}`}
      style={{
        transform: `translateX(calc(${offset} * var(--carousel-step))) scale(${scale})`,
        opacity: buffered ? 0 : opacity,
        zIndex: isCenter ? 10 : abs === 1 ? 6 : 2,
        cursor: buffered ? "default" : "pointer",
        pointerEvents: buffered ? "none" : "auto",
      }}
      role={buffered ? undefined : "button"}
      aria-hidden={buffered || undefined}
      tabIndex={isCenter ? 0 : -1}
      aria-label={title}
      onClick={buffered ? undefined : () => isCenter ? onSelect(item) : onFocus(index)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (isCenter) onSelect(item);
          else if (!buffered) onFocus(index);
        }
      }}
    >
      <div className="carousel-poster-wrap">
        {poster ? (
          <img
            src={poster}
            alt={title}
            className="carousel-poster"
            draggable={false}
            loading={abs > 1 ? "lazy" : "eager"}
            decoding="async"
            width={170}
            height={255}
          />
        ) : (
          <div className="carousel-poster carousel-poster--placeholder">
            <span>{title}</span>
          </div>
        )}

        {isUnreleased && (
          <div className="carousel-unreleased-overlay">
            <span className="carousel-unreleased-label">{t("trending.comingSoon")}</span>
            {releaseLabel && (
              <span className="carousel-unreleased-date">{releaseLabel}</span>
            )}
          </div>
        )}

        {isCenter && item.vote_average > 0 && (
          <div className="carousel-score">
            <StarIcon size={10} />
            {item.vote_average.toFixed(1)}
          </div>
        )}
        {isCenter && (
          <div className="carousel-badge-wrap">
            <RatingBadge cert={ageRating} restricted={restricted} />
          </div>
        )}
        {isCenter && plays ? (
          <div className="carousel-anime-badge carousel-plays-badge">{t(`mediaCard.plays.${plays}`)}</div>
        ) : (
          isCenter && isAnime && <div className="carousel-anime-badge">{t("trending.anime")}</div>
        )}
      </div>

      {isCenter && (
        <div className="carousel-info">
          <div className="carousel-info__title">{title}</div>
          <div className="carousel-info__meta">
            {year && <span>{year}</span>}
            {item.media_type && (
              <span className="carousel-info__type">
                {item.media_type === "tv" ? t("common.series") : t("common.movie")}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
});

// ── Main component ────────────────────────────────────────────────────────────

export default function TrendingCarousel({
  items,
  onSelect,
  title,
  titleHighlight,
  action, // button at the end of the title line
  ratingsMap = {},
}) {
  const { t } = useTranslation();
  const playableKind = usePlayableKind();
  const count = items.length;
  const activeRef = useRef(0);
  const [active, setActive] = useState(0);
  const previousRef = useRef(0);
  const hoverRef = useRef(false);

  const intervalRef = useRef(null);
  const isFocusedRef = useRef(false);
  const wheelThrottle = useRef(false);
  const touchStartX = useRef(null);
  const containerRef = useRef(null);
  const sectionRef = useRef(null);

  // ── Navigation ─────────────────────────────────────────────────────────────

  const go = useCallback((idx) => {
    if (count <= 1) return;
    const next = ((idx % count) + count) % count;
    if (next === activeRef.current) return;
    previousRef.current = activeRef.current;
    activeRef.current = next;
    setActive(next);
  }, [count]);

  const goNext = useCallback(() => go(activeRef.current + 1), [go]);
  const goPrev = useCallback(() => go(activeRef.current - 1), [go]);

  const startCycle = useCallback(() => {
    clearInterval(intervalRef.current);
    if (!isFocusedRef.current || hoverRef.current || document.hidden ||
        sectionRef.current?.contains(document.activeElement) ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.body.classList.contains("no-anim")) return;
    intervalRef.current = setInterval(goNext, 4500);
  }, [goNext]);

  const resetInterval = useCallback(() => startCycle(), [startCycle]);

  useEffect(() => {
    if (count <= 1 || !sectionRef.current) return;
    return registerCarouselFocus(sectionRef.current, (focused) => {
      isFocusedRef.current = focused;
      if (focused) startCycle();
      else clearInterval(intervalRef.current);
    });
  }, [count, startCycle]);

  useEffect(() => {
    if (activeRef.current >= count) {
      activeRef.current = 0;
      previousRef.current = 0;
      setActive(0);
    }
    return () => {
      isFocusedRef.current = false;
      clearInterval(intervalRef.current);
    };
  }, [count]);

  // ── Wheel ──────────────────────────────────────────────────────────────────

  const handleWheel = useCallback(
    (e) => {
      // Only capture the event when the gesture is horizontal.
      const isHorizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!isHorizontal) return;

      e.preventDefault();
      if (wheelThrottle.current) return;
      wheelThrottle.current = true;
      setTimeout(() => {
        wheelThrottle.current = false;
      }, 600);
      if (e.deltaX > 0) {
        goNext();
      } else {
        goPrev();
      }
      resetInterval();
    },
    [goNext, goPrev, resetInterval],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [handleWheel]);

  // ── Touch ──────────────────────────────────────────────────────────────────

  const onTouchStart = useCallback((e) => {
    touchStartX.current = e.touches[0].clientX;
  }, []);
  const onTouchEnd = useCallback(
    (e) => {
      if (touchStartX.current === null) return;
      const dx = e.changedTouches[0].clientX - touchStartX.current;
      touchStartX.current = null;
      if (Math.abs(dx) < 40) return;
      dx < 0 ? goNext() : goPrev();
      resetInterval();
    },
    [goNext, goPrev, resetInterval],
  );

  const handlePrev = useCallback(() => {
    goPrev();
    resetInterval();
  }, [goPrev, resetInterval]);
  const handleNext = useCallback(() => {
    goNext();
    resetInterval();
  }, [goNext, resetInterval]);
  const handleDot = useCallback(
    (i) => {
      go(i);
      resetInterval();
    },
    [go, resetInterval],
  );

  // ── Slot & rating data ─────────────────────────────────────────────────────

  const activeIndex = count ? active % count : 0;
  const slots = useMemo(
    () => getCarouselSlots(count, activeIndex, previousRef.current % (count || 1)),
    [count, activeIndex],
  );

  const selectIndex = useCallback((index) => {
    go(index);
    resetInterval();
  }, [go, resetInterval]);

  const activeItem = items[activeIndex];
  const activeType = activeItem?.media_type === "tv" ? "tv" : "movie";
  const activeRatingKey = activeItem ? `${activeType}_${activeItem.id}` : null;
  const activeRating = activeRatingKey ? ratingsMap[activeRatingKey] || {} : {};

  const dots = getCarouselDots(count, activeIndex);

  if (!items || count === 0) return null;

  return (
    <div
      className="carousel-section"
      ref={sectionRef}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          hoverRef.current = true;
          clearInterval(intervalRef.current);
        }
      }}
      onPointerLeave={() => {
        hoverRef.current = false;
        startCycle();
      }}
      onFocus={() => clearInterval(intervalRef.current)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget) && isFocusedRef.current) startCycle();
      }}
    >
      <div className="section-title">
        {titleHighlight ? (
          <>
            {title}&nbsp;
            <span style={{ color: "var(--red)" }}>{titleHighlight}</span>
          </>
        ) : (
          title
        )}
        {action}
      </div>

      <div
        className="carousel-wrapper"
        ref={containerRef}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <button
          className="carousel-btn carousel-btn--left"
          onClick={handlePrev}
          aria-label={t("trending.previous")}
        >
          <ChevronLeftIcon size={22} />
        </button>

        <div className="carousel-track">
          {slots.map(({ offset, index, previousOffset }) => {
            const isCenter = offset === 0;
            const ratingData = isCenter ? activeRating : {};
            return (
              <CarouselSlot
                key={index}
                index={index}
                item={items[index]}
                offset={offset}
                wrapped={Math.abs(offset - previousOffset) > 3}
                onSelect={onSelect}
                onFocus={selectIndex}
                ageRating={isCenter ? ratingData.cert : null}
                restricted={isCenter ? ratingData.restricted : false}
                isAnime={isCenter ? isAnimeContent(items[index]) : false}
                plays={isCenter ? playableKind(items[index]) : null}
              />
            );
          })}
        </div>

        <button
          className="carousel-btn carousel-btn--right"
          onClick={handleNext}
          aria-label={t("trending.next")}
        >
          <ChevronRightIcon size={22} />
        </button>
      </div>

      <div className="carousel-dots">
        {dots.map((i) => (
          <button
            key={`dot-${i}`}
            className={`carousel-dot${active === i ? " carousel-dot--active" : ""}`}
            onClick={() => handleDot(i)}
            aria-label={t("trending.goTo", { number: i + 1 })}
          />
        ))}
        {count > dots.length && (
          <span className="carousel-dots__more">+{count - dots.length}</span>
        )}
      </div>
    </div>
  );
}
