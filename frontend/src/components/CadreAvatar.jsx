import React, { useState } from 'react';

function extractInitials(fullName) {
  if (!fullName) return 'CĐ';
  const cleaned = String(fullName)
    .replace(/^(PGS\.?|GS\.?|TS\.?|ThS\.?|CN\.?|KS\.?|Cô|Thầy)\s*/gi, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CĐ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const CadreAvatar = ({ photo, name, role = '', size = 56 }) => {
  const [imgFailed, setImgFailed] = useState(false);

  const isDefault =
    !photo ||
    imgFailed ||
    photo.includes('default-avatar') ||
    photo.includes('unsplash.com');

  if (!isDefault) {
    return (
      <img
        src={photo}
        alt={name}
        width={size}
        height={size}
        className="cadre-real-avatar"
        style={{ width: `${size}px`, height: `${size}px` }}
        onError={() => setImgFailed(true)}
      />
    );
  }

  let variant = 'cadre-monogram-member';
  if (role.includes('Chủ tịch') && !role.includes('Phó')) {
    variant = 'cadre-monogram-president';
  } else if (role.includes('Phó Chủ tịch') || role.includes('Chủ nhiệm')) {
    variant = 'cadre-monogram-vice';
  }

  const fontSize = Math.round(size * 0.34);

  return (
    <span
      className={`cadre-monogram ${variant}`}
      style={{ width: `${size}px`, height: `${size}px`, fontSize: `${fontSize}px` }}
      aria-hidden="true"
    >
      {extractInitials(name)}
    </span>
  );
};

export default CadreAvatar;
