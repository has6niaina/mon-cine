import { imgUrl } from "../utils/api";

export default function DetailBackdrop({ path }) {
  if (!path) return null;
  return (
    <picture className="detail-bg" aria-hidden="true">
      <source media="(max-width: 720px)" srcSet={imgUrl(path, "w780")} />
      <img src={imgUrl(path, "w1280")} alt="" decoding="async" />
    </picture>
  );
}
