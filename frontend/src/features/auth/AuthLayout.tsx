import { GraduationCap } from "lucide-react";
import type { ReactNode } from "react";

export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-4">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-border bg-surface shadow-card md:grid-cols-[1.05fr_1fr]">
        <div className="hidden flex-col justify-between bg-gradient-to-br from-accent/20 via-surface to-card p-8 md:flex">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-7 w-7 text-accent" />
            <span className="font-semibold tracking-wide">STUDYSPACE</span>
          </div>
          <div>
            <h1 className="text-2xl font-semibold leading-snug">
              Учитесь вместе.
              <br />
              Собирайте знания.
              <br />
              Думайте структурно.
            </h1>
            <p className="mt-3 text-sm text-muted">
              Комнаты для совместной учёбы, база знаний, дискуссии и AI-конспекты — в одном
              пространстве.
            </p>
          </div>
          <p className="text-xs text-muted">Совместная учёба · База знаний · Дискуссии</p>
        </div>

        <div className="p-6 sm:p-8">
          <div className="mb-6 md:hidden">
            <GraduationCap className="h-7 w-7 text-accent" />
          </div>
          <h2 className="text-xl font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
          <div className="mt-6">{children}</div>
          <div className="mt-5 text-sm text-muted">{footer}</div>
        </div>
      </div>
    </div>
  );
}
