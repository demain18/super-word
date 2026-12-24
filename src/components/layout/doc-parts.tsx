import type { ReactNode } from 'react';
import NextLink from 'next/link';

/** 이용약관, 개인정보처리방침, 환불 정책 본문에 쓰는 조각 */
export interface PolicyDoc {
  title: string;
  date: string;
  body: ReactNode;
}

const link = { color: 'inherit', textDecoration: 'underline' };

export const Sec = ({ h, id, children }: { h?: string; id?: string; children: ReactNode }) => (
  <section id={id} style={{ marginBottom: 24 }}>
    {h && <h2 style={{ fontSize: 18, fontWeight: 700, marginBottom: 8 }}>{h}</h2>}
    {children}
  </section>
);

export const Ul = ({ children }: { children: ReactNode }) => <ul style={{ paddingLeft: 18, marginTop: 6 }}>{children}</ul>;

export const Ol = ({ children }: { children: ReactNode }) => <ol style={{ display: 'grid', gap: 6, paddingLeft: 18 }}>{children}</ol>;

export const P = ({ children }: { children: ReactNode }) => <p style={{ marginTop: 14 }}>{children}</p>;

export const Note = ({ children }: { children: ReactNode }) => <p style={{ marginTop: 36, fontSize: 12, color: '#565959' }}>{children}</p>;

export const A = ({ href, children }: { href: string; children: ReactNode }) =>
  href.startsWith('http') ? (
    <a href={href} target="_blank" rel="noopener noreferrer" style={link}>
      {children}
    </a>
  ) : (
    <NextLink href={href} style={link}>
      {children}
    </NextLink>
  );
