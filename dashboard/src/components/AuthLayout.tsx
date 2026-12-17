import type { ReactNode } from 'react';
import { Brand } from './Shell';

/** Sign-in pages sit in front of a freshly cleaned room. The glass card keeps the form readable. */
export function AuthLayout({ title, text, children }: { title: string; text: string; children: ReactNode }) {
  return (
    <div className="auth-photo grid min-h-dvh items-center justify-items-center p-4 lg:justify-items-end lg:pr-[8vw]">
      <div className="glass auth-card w-full max-w-md rounded-[2rem] p-8 sm:p-11">
        <Brand />
        <h1 className="mt-10 text-3xl">{title}</h1>
        <p className="mt-1 mb-7 text-muted">{text}</p>
        {children}
      </div>
    </div>
  );
}
