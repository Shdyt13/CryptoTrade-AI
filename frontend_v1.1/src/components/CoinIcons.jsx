import React from 'react';

/**
 * Emblem Logo Utama CryptoTrade AI (HD Vector):
 * Menggabungkan busur Silver-Platinum 'C', 4 Candlestick Emas menanjak,
 * Panah Kurva Emas Dinamis, dan Monogram Segitiga Emas 'A' sesuai referensi.
 */
export const TradingLogoIcon = ({ size = 44, className = '', withFrame = false }) => {
  const id = React.useId().replace(/:/g, '');
  const frameBgId = `ctFrameBg-${id}`;
  const platGradId = `ctPlatGrad-${id}`;
  const goldRichId = `ctGoldRich-${id}`;
  const arrowGoldId = `ctArrowGold-${id}`;
  const goldShadowId = `ctGoldShadow-${id}`;
  const glowId = `ctGlow-${id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <radialGradient id={frameBgId} cx="50%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#102040" />
          <stop offset="100%" stopColor="#050B18" />
        </radialGradient>

        {/* Platinum / Silver Gradient untuk huruf 'C' */}
        <linearGradient
          id={platGradId}
          x1="14"
          y1="18"
          x2="72"
          y2="108"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="40%" stopColor="#E5E8EE" />
          <stop offset="78%" stopColor="#9FA6B2" />
          <stop offset="100%" stopColor="#6D7482" />
        </linearGradient>

        {/* Metallic Antique Gold Gradient untuk Candlestick & Monogram 'A' */}
        <linearGradient
          id={goldRichId}
          x1="22"
          y1="18"
          x2="114"
          y2="112"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FAE8B4" />
          <stop offset="32%" stopColor="#E4C37A" />
          <stop offset="68%" stopColor="#0066FF" />
          <stop offset="100%" stopColor="#8A6523" />
        </linearGradient>

        {/* Bright Specular Gold untuk Panah Melengkung */}
        <linearGradient
          id={arrowGoldId}
          x1="12"
          y1="102"
          x2="108"
          y2="18"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#9E762E" />
          <stop offset="45%" stopColor="#E3C278" />
          <stop offset="82%" stopColor="#FFF0C2" />
          <stop offset="100%" stopColor="#0066FF" />
        </linearGradient>

        {/* Shadow Bevel Emas untuk efek 3D pada huruf 'A' */}
        <linearGradient
          id={goldShadowId}
          x1="65"
          y1="64"
          x2="116"
          y2="110"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0066FF" />
          <stop offset="100%" stopColor="#6E4F19" />
        </linearGradient>

        <filter id={glowId} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="2" stdDeviation="2.5" floodColor="#000000" floodOpacity="0.55" />
        </filter>
      </defs>

      {withFrame && (
        <rect
          x="4"
          y="4"
          width="120"
          height="120"
          rx="26"
          fill={`url(#${frameBgId})`}
          stroke="#38BDF8"
          strokeWidth="2.5"
          strokeOpacity="0.6"
        />
      )}

      <g filter={`url(#${glowId})`}>
        {/* Busur Silver Platinum 'C' */}
        <path
          d="M84 26 H46 C26 26 12 41 12 63 C12 77 19 89 30 96 L45 83 C36 79 30 71 30 61 C30 48 39 40 52 40 H72 L84 26 Z"
          fill={`url(#${platGradId})`}
        />
        {/* Aksen Sayap Bawah Silver */}
        <path
          d="M34 108 H53 L66 85 L40 99 C37 101 35 104 34 108 Z"
          fill={`url(#${platGradId})`}
          opacity="0.88"
        />

        {/* 4 Candlestick Emas Menanjak di dalam 'C' */}
        {/* Candle 1 */}
        <line x1="34" y1="68" x2="34" y2="86" stroke={`url(#${goldRichId})`} strokeWidth="2.6" strokeLinecap="round" />
        <rect x="30.2" y="72" width="7.6" height="9.5" rx="1.5" fill={`url(#${goldRichId})`} />
        {/* Candle 2 */}
        <line x1="46" y1="57" x2="46" y2="79" stroke={`url(#${goldRichId})`} strokeWidth="2.6" strokeLinecap="round" />
        <rect x="42.2" y="61.5" width="7.6" height="12.5" rx="1.5" fill={`url(#${goldRichId})`} />
        {/* Candle 3 */}
        <line x1="58" y1="47" x2="58" y2="70" stroke={`url(#${goldRichId})`} strokeWidth="2.6" strokeLinecap="round" />
        <rect x="54.2" y="51.5" width="7.6" height="13.5" rx="1.5" fill={`url(#${goldRichId})`} />
        {/* Candle 4 */}
        <line x1="70" y1="38" x2="70" y2="62" stroke={`url(#${goldRichId})`} strokeWidth="2.6" strokeLinecap="round" />
        <rect x="66.2" y="42.5" width="7.6" height="14" rx="1.5" fill={`url(#${goldRichId})`} />

        {/* Panah Kurva Emas Melengkung ke Kanan Atas */}
        <path
          d="M10 103 C36 100 64 82 95 35 L87 30 L110 17 L106 43 L99 39 C68 86 39 103 10 103 Z"
          fill={`url(#${arrowGoldId})`}
        />

        {/* Monogram Segitiga Emas 'A' di Kanan Bawah */}
        <path
          d="M90 56 L59 108 H75 L91 81 L101 96 H86 L79 108 H118 L90 56 Z"
          fill={`url(#${goldRichId})`}
        />
        <path
          d="M91 81 L101 96 H86 L79 108 H118 L90 56 L91 81 Z"
          fill={`url(#${goldShadowId})`}
          opacity="0.35"
        />
      </g>
    </svg>
  );
};

/**
 * Icon Logo Resmi Ethereum (ETH) — High Definition
 */
export const EthLogoIcon = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <linearGradient id="ethBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#627EEA" />
        <stop offset="100%" stopColor="#3B5998" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="30" fill="url(#ethBg)" stroke="#38BDF8" strokeWidth="1.8" strokeOpacity="0.6" />
    <polygon points="32,10 18,32.5 32,26.2" fill="#F8FAFC" fillOpacity="0.95" />
    <polygon points="32,10 46,32.5 32,26.2" fill="#F8FAFC" fillOpacity="0.7" />
    <polygon points="32,26.2 18,32.5 32,40.5" fill="#F8FAFC" fillOpacity="0.85" />
    <polygon points="32,26.2 46,32.5 32,40.5" fill="#F8FAFC" fillOpacity="0.55" />
    <polygon points="32,43.2 18,35.2 32,54" fill="#F8FAFC" fillOpacity="0.95" />
    <polygon points="32,43.2 46,35.2 32,54" fill="#F8FAFC" fillOpacity="0.7" />
  </svg>
);

/**
 * Icon Logo Resmi Sui Network (SUI) — High Definition
 */
export const SuiLogoIcon = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <linearGradient id="suiBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#4DA2FF" />
        <stop offset="100%" stopColor="#0284C7" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="30" fill="url(#suiBg)" stroke="#38BDF8" strokeWidth="1.8" strokeOpacity="0.6" />
    <path
      d="M32 11C32 11 17 26.5 17 37.5C17 45.8 23.7 52.5 32 52.5C40.3 52.5 47 45.8 47 37.5C47 26.5 32 11 32 11Z"
      stroke="#F8FAFC"
      strokeWidth="4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M23.5 34.5C26.5 31 31.5 31.5 34.5 35.5C37.5 39.5 41.5 39.5 44.5 36.5"
      stroke="#F8FAFC"
      strokeWidth="3.8"
      strokeLinecap="round"
    />
    <path
      d="M26 25.5C29 23.5 33 24 36 27.5"
      stroke="#F8FAFC"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeOpacity="0.85"
    />
  </svg>
);

/**
 * Icon Logo Resmi Bitcoin (BTC) — High Definition
 */
export const BtcLogoIcon = ({ size = 24, className = '' }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <defs>
      <linearGradient id="btcBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#F7931A" />
        <stop offset="100%" stopColor="#C2640A" />
      </linearGradient>
    </defs>
    <circle cx="32" cy="32" r="30" fill="url(#btcBg)" stroke="#38BDF8" strokeWidth="1.8" strokeOpacity="0.7" />
    <g transform="rotate(14 32 32)">
      <path
        d="M27.5 14V18.5M34.5 14V18.5M27.5 45.5V50M34.5 45.5V50"
        stroke="#F8FAFC"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M22.5 19.5H35.5C39.8 19.5 42.8 21.8 42.8 25.5C42.8 28.4 40.9 30.5 38 31.2C41.6 31.9 44 34.4 44 37.9C44 42.2 40.6 44.8 35.8 44.8H22.5V19.5ZM27.5 29.6H34.2C36.6 29.6 38 28.4 38 26.4C38 24.4 36.6 23.3 34.2 23.3H27.5V29.6ZM27.5 40.8H35C37.6 40.8 39.1 39.5 39.1 37.2C39.1 35 37.5 33.7 35 33.7H27.5V40.8Z"
        fill="#F8FAFC"
      />
    </g>
  </svg>
);

/**
 * Icon Logo Resmi Solana (SOL) — High Definition
 */
export const SolLogoIcon = ({ size = 24, className = '' }) => {
  const id = React.useId().replace(/:/g, '');
  const backgroundId = `solBg-${id}`;
  const markId = `solMark-${id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <defs>
        <linearGradient
          id={backgroundId}
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1B1438" />
          <stop offset="100%" stopColor="#0D1924" />
        </linearGradient>
        <linearGradient
          id={markId}
          x1="16"
          y1="48"
          x2="48"
          y2="16"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#9945FF" />
          <stop offset="52%" stopColor="#43B4CA" />
          <stop offset="100%" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <circle
        cx="32"
        cy="32"
        r="30"
        fill={`url(#${backgroundId})`}
        stroke="#38BDF8"
        strokeWidth="1.8"
        strokeOpacity="0.65"
      />
      <path
        d="M20.2 39.8C20.6 39.4 21.1 39.2 21.7 39.2H46.5C47.4 39.2 47.9 40.3 47.2 40.9L43.8 44.3C43.4 44.7 42.9 44.9 42.3 44.9H17.5C16.6 44.9 16.1 43.8 16.8 43.2L20.2 39.8Z"
        fill={`url(#${markId})`}
      />
      <path
        d="M20.2 19.7C20.6 19.3 21.1 19.1 21.7 19.1H46.5C47.4 19.1 47.9 20.2 47.2 20.8L43.8 24.2C43.4 24.6 42.9 24.8 42.3 24.8H17.5C16.6 24.8 16.1 23.7 16.8 23.1L20.2 19.7Z"
        fill={`url(#${markId})`}
      />
      <path
        d="M43.8 29.7C43.4 29.3 42.9 29.1 42.3 29.1H17.5C16.6 29.1 16.1 30.2 16.8 30.8L20.2 34.2C20.6 34.6 21.1 34.8 21.7 34.8H46.5C47.4 34.8 47.9 33.7 47.2 33.1L43.8 29.7Z"
        fill={`url(#${markId})`}
      />
    </svg>
  );
};

export const CoinLogo = ({ coin = 'ETH', size = 24, className = '' }) => {
  const code = (coin || 'ETH').toUpperCase();
  if (code === 'BTC') {
    return <BtcLogoIcon size={size} className={className} />;
  }
  if (code === 'SOL') {
    return <SolLogoIcon size={size} className={className} />;
  }
  if (code === 'SUI') {
    return <SuiLogoIcon size={size} className={className} />;
  }
  return <EthLogoIcon size={size} className={className} />;
};

/**
 * Icon Mata Uang Individual HD untuk Pair Forex (EUR, GBP, USD, JPY, XAU, AUD, CAD)
 */
const CurrencyBadgeSvg = ({ currency, idPrefix }) => {
  switch (currency) {
    case 'EUR':
      return (
        <>
          <defs>
            <linearGradient id={`${idPrefix}-eur`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0A45A6" />
              <stop offset="100%" stopColor="#002366" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${idPrefix}-eur)`} stroke="#38BDF8" strokeWidth="2" />
          <circle cx="32" cy="11" r="2" fill="#FACC15" />
          <circle cx="43" cy="14" r="1.7" fill="#FACC15" />
          <circle cx="50" cy="22" r="1.7" fill="#FACC15" />
          <circle cx="53" cy="32" r="2" fill="#FACC15" />
          <circle cx="50" cy="42" r="1.7" fill="#FACC15" />
          <circle cx="43" cy="50" r="1.7" fill="#FACC15" />
          <circle cx="32" cy="53" r="2" fill="#FACC15" />
          <circle cx="21" cy="50" r="1.7" fill="#FACC15" />
          <circle cx="14" cy="42" r="1.7" fill="#FACC15" />
          <circle cx="11" cy="32" r="2" fill="#FACC15" />
          <circle cx="14" cy="22" r="1.7" fill="#FACC15" />
          <circle cx="21" cy="14" r="1.7" fill="#FACC15" />
          <text
            x="32"
            y="40"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="24"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            €
          </text>
        </>
      );
    case 'GBP':
      return (
        <>
          <defs>
            <linearGradient id={`${idPrefix}-gbp`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1B3B8C" />
              <stop offset="100%" stopColor="#0B1E54" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${idPrefix}-gbp)`} stroke="#38BDF8" strokeWidth="2" />
          <path d="M32 4V60M4 32H60" stroke="#F8FAFC" strokeWidth="7" strokeOpacity="0.22" />
          <path d="M32 4V60M4 32H60" stroke="#DC2626" strokeWidth="3.5" strokeOpacity="0.55" />
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="26"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            £
          </text>
        </>
      );
    case 'JPY':
      return (
        <>
          <circle cx="32" cy="32" r="30" fill="#F8FAFC" stroke="#38BDF8" strokeWidth="2" />
          <circle cx="32" cy="32" r="17" fill="#CE1126" />
          <text
            x="32"
            y="40"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="22"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            ¥
          </text>
        </>
      );
    case 'XAU':
      return (
        <>
          <defs>
            <linearGradient id={`${idPrefix}-xauBg`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B2B10" />
              <stop offset="100%" stopColor="#141008" />
            </linearGradient>
            <linearGradient id={`${idPrefix}-goldBar`} x1="14" y1="16" x2="50" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFF2B8" />
              <stop offset="45%" stopColor="#E6BD5C" />
              <stop offset="100%" stopColor="#9A6B17" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${idPrefix}-xauBg)`} stroke="#E6BD5C" strokeWidth="2.2" />
          <polygon points="18,42 23,23 41,23 46,42" fill={`url(#${idPrefix}-goldBar)`} stroke="#FFF2B8" strokeWidth="1.2" />
          <text
            x="32"
            y="37"
            textAnchor="middle"
            fill="#1A1205"
            fontSize="13.5"
            fontWeight="900"
            fontFamily="system-ui, sans-serif"
          >
            Au
          </text>
        </>
      );
    case 'AUD':
      return (
        <>
          <defs>
            <linearGradient id={`${idPrefix}-aud`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0E4DA4" />
              <stop offset="100%" stopColor="#061D4A" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${idPrefix}-aud)`} stroke="#38BDF8" strokeWidth="2" />
          <circle cx="48" cy="18" r="2.2" fill="#FACC15" />
          <circle cx="51" cy="27" r="1.6" fill="#F8FAFC" />
          <circle cx="46" cy="46" r="2" fill="#F8FAFC" />
          <text
            x="29"
            y="40"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="21"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            A$
          </text>
        </>
      );
    case 'CAD':
      return (
        <>
          <defs>
            <linearGradient id={`${idPrefix}-cad`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#DC2626" />
              <stop offset="100%" stopColor="#991B1B" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${idPrefix}-cad)`} stroke="#38BDF8" strokeWidth="2" />
          <rect x="20" y="6" width="24" height="52" fill="#F8FAFC" fillOpacity="0.16" />
          <text
            x="32"
            y="40"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="21"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            C$
          </text>
        </>
      );
    case 'USD':
    default:
      return (
        <>
          <defs>
            <linearGradient id={`${idPrefix}-usd`} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F6B50" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="32" r="30" fill={`url(#${idPrefix}-usd)`} stroke="#38BDF8" strokeWidth="2" />
          <text
            x="32"
            y="41"
            textAnchor="middle"
            fill="#F8FAFC"
            fontSize="26"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            $
          </text>
        </>
      );
  }
};

/**
 * Logo Pair Forex HD bergaya TradingView (Dual overlapping currency emblems: Base + Quote)
 */
export const ForexPairLogo = ({ pair = 'EURUSD', size = 28, className = '' }) => {
  const clean = String(pair || 'EURUSD').replace(/[^A-Za-z]/g, '').toUpperCase();
  const base = clean.slice(0, 3) || 'EUR';
  const quote = clean.slice(3, 6) || 'USD';
  const idBase = `fx-${clean}-b`;
  const idQuote = `fx-${clean}-q`;
  const baseSize = Math.round(size * 0.82);
  const quoteSize = Math.round(size * 0.62);

  return (
    <span
      className={`relative inline-flex items-center shrink-0 ${className}`}
      style={{ width: size + Math.round(size * 0.28), height: size }}
      aria-hidden="true"
    >
      <svg
        width={baseSize}
        height={baseSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute left-0 top-0 drop-shadow"
      >
        <CurrencyBadgeSvg currency={base} idPrefix={idBase} />
      </svg>
      <svg
        width={quoteSize}
        height={quoteSize}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute right-0 bottom-0 drop-shadow-md"
      >
        <CurrencyBadgeSvg currency={quote} idPrefix={idQuote} />
      </svg>
    </span>
  );
};
