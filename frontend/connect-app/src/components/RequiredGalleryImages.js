import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useMedia } from "./MediaContext";
import { useTranslation } from "react-i18next";
import "./RequiredGalleryImages.css";

/**
 * Wrap any exercise: it will render only if the user has
 * `min` or more photos in the gallery. Otherwise it shows
 * a message with a button that jumps to /gallery.
 */
export default function RequiredGalleryImages({ min = 20, children }) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { photos, fetchMediaData } = useMedia();
  const hasFetchedRef = useRef(false);

  /* make sure photos are loaded */
  useEffect(() => {
    if (photos.length === 0 && !hasFetchedRef.current) {
      fetchMediaData();
      hasFetchedRef.current = true;
    }
  }, [photos.length, fetchMediaData]);

  /* not enough images → block */
  if (photos.length < min) {
    return (
        <div className="gallery‑gate">
          <h2 className="gate‑title">
            {t("exercise.common.requiredGallery.title")}
          </h2>
          <p className="gate‑body">
            {t("exercise.common.requiredGallery.body1", { min })} <br />
            {t("exercise.common.requiredGallery.body2")}
          </p>
  
          <button
            className="gate‑button"
            onClick={() => navigate("/gallery")}
          >
            {t("exercise.common.requiredGallery.goToGallery")}
          </button>
        </div>
      );
  }

  /* requirement met → render the exercise */
  return children;
}
