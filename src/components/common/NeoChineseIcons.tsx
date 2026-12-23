import React from 'react';

interface IconProps {
  className?: string;
}

/** 品牌朱砂印章「行」 */
export const CinnabarSealIcon: React.FC<IconProps> = ({ className = 'w-7 h-7' }) => (
  <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
    <rect x="2" y="2" width="32" height="32" rx="7" fill="#B83B32" />
    <rect
      x="4.5"
      y="4.5"
      width="27"
      height="27"
      rx="5"
      stroke="#F9F7F2"
      strokeOpacity="0.45"
      strokeWidth="1"
    />
    <text
      x="18"
      y="24.5"
      textAnchor="middle"
      fill="#F9F7F2"
      fontSize="18"
      fontWeight="700"
      fontFamily="'Noto Serif SC', 'Songti SC', serif"
    >
      行
    </text>
  </svg>
);

/** 极简山水云纹分隔线 */
export const MountainCloudDivider: React.FC<IconProps> = ({ className = 'w-full h-4' }) => (
  <svg
    viewBox="0 0 320 18"
    fill="none"
    preserveAspectRatio="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M0 13 H108 Q124 13 134 6 Q142 1 150 8 Q158 14 166 7 Q175 2 184 8 Q194 13 212 13 H320"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeOpacity="0.3"
    />
  </svg>
);

/** 飞檐地标图标（景点） */
export const EavesLandmarkIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M3 10.5C6.5 9.8 9.5 7.5 12 4.5C14.5 7.5 17.5 9.8 21 10.5"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M6.5 10.5V19M17.5 10.5V19M4.5 19H19.5M10 19V14.5H14V19"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

/** 茶盏食肆图标（餐饮） */
export const TeacupDiningIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M5 10.5H19C19 15 16 18 12 18C8 18 5 15 5 10.5Z"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinejoin="round"
    />
    <path
      d="M8.5 20H15.5M9.5 7C9.5 5.8 10.3 5 10.3 4M14 7C14 5.8 14.8 5 14.8 4"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

/** 卷轴行程图标 */
export const ScrollItineraryIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M6 5H17C18.7 5 20 6.3 20 8V17C20 18.7 18.7 20 17 20H7C5.3 20 4 18.7 4 17V7C4 5.9 4.9 5 6 5Z"
      stroke="currentColor"
      strokeWidth="1.7"
    />
    <path
      d="M8 9.5H16M8 13H16M8 16.5H12.5"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
    />
  </svg>
);

/** 司南罗盘图标（地图） */
export const SiNanCompassIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.7" />
    <path
      d="M15.6 8.4L13.7 13.7L8.4 15.6L10.3 10.3L15.6 8.4Z"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="1.2" fill="currentColor" />
  </svg>
);
