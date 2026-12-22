// 디자인 토큰. 근거는 docs/DESIGN.md (Amazon AUI 디자인 시스템 차용).
export const theme = {
  colors: {
    // 버튼(역할별): 주요 진행은 노랑, 즉시 실행(다운로드)은 주황
    primary: '#FFD814',
    primaryBorder: '#FFD814',
    primaryHover: '#FFCE12',
    primaryActive: '#F7C600',
    buy: '#FFA41C',
    buyBorder: '#FFA41C',
    buyHover: '#FF8400',
    buyActive: '#FF6E21',
    searchButton: '#FEBD69',
    searchButtonHover: '#F3A847',

    // 내비
    navBelt: '#131921',
    navMain: '#232F3E',
    secondary: '#232F3E',
    secondaryHover: '#37475A',

    // 텍스트
    textPrimary: '#0F1111',
    textSecondary: '#565959',
    textMuted: '#6F7373',
    textLink: '#2162A1',
    textLinkHover: '#0C3353',
    textLinkAlt: '#C7511F',
    price: '#C10015',
    dark: '#0F1111',
    mediumGray: '#565959',

    // 표면과 선
    background: '#FFFFFF',
    backgroundLight: '#F7F8F8',
    offset: '#F0F2F2',
    boxHeader: '#F0F2F2',
    white: '#FFFFFF',
    borderGray: '#D5D9D9',
    cardBorder: '#D5D9D9',
    popoverBorder: '#BBBFBF',
    inputBorder: '#888C8C',
    buttonBorder: '#888C8C',
    divider: '#E7E7E7',
    lightGray: '#DDDDDD',

    // 선택, 포커스
    accent: '#2162A1',
    accentHover: '#0C3353',
    focusRing: '#C8E3FF',
    pressedBg: '#EDF8FF',
    pressedBorder: '#1C89E3',
    selectedBg: '#FFFFFF',
    selectedBorder: '#2162A1',

    // 상태
    success: '#0B7B3C',
    info: '#2162A1',
    warning: '#C7511F',
    error: '#C10015',

    footerTop: '#37475A',
    footer: '#232F3E',

    cardShadow: '0 2px 5px 0 rgba(213,217,217,.5)',
  },
  typography: {
    fontFamily:
      "'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', Arial, sans-serif",
    // a-size-* 스케일
    fontSize: {
      xs: '12px',
      sm: '13px',
      base: '14px',
      md: '16px',
      lg: '18px',
      xl: '21px',
      xxl: '24px',
      xxxl: '28px',
      hero: '28px',
    },
    fontWeight: {
      normal: 400,
      medium: 500,
      bold: 700,
      heavy: 700,
    },
    lineHeight: {
      tight: 1.3,
      normal: 1.5,
      relaxed: 1.6,
    },
  },
  // a-spacing-* 스케일 (4px 격자)
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '12px',
    lg: '16px',
    xl: '20px',
    xxl: '24px',
    xxxl: '32px',
    section: '40px',
  },
  borderRadius: {
    sm: '4px',
    md: '8px',
    lg: '8px',
    xl: '8px',
    pill: '100px',
  },
  breakpoints: {
    mobile: '480px',
    tablet: '768px',
    desktop: '1024px',
    wide: '1280px',
  },
  shadows: {
    button: '0 2px 5px 0 rgba(213,217,217,.5)',
    card: 'none',
    cardHover: '0 2px 5px 0 rgba(15,17,17,.15)',
    elevated: '0 2px 5px 0 rgba(15,17,17,.15)',
    popover: '0 0 14px 0 rgba(15,17,17,.5)',
    nav: 'none',
    inputInset: '0 1px 2px rgba(15,17,17,.15) inset',
    focus: '0 0 0 3px #C8E3FF',
  },
  transitions: {
    fast: '120ms ease-out',
    normal: '200ms ease-out',
    slow: '320ms ease-out',
  },
} as const;

export type Theme = typeof theme;

/** 입력창 포커스 스타일 (테두리 파랑 + 연한 파랑 링). */
export const focusStyle = `
  outline: none;
  border-color: ${theme.colors.accent};
  box-shadow: ${theme.shadows.focus};
`;

/** 버튼 키보드 포커스 (a-button:focus-visible): 2px 회색 외곽선, 2px 띄움. */
export const focusOutline = `
  outline: 2px solid #888C8C;
  outline-offset: 2px;
`;
