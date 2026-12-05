import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-5xl font-semibold text-accent">404</p>
      <h1 className="text-xl font-semibold">Страница не найдена</h1>
      <p className="max-w-sm text-sm text-muted">
        Возможно, ссылка устарела или страница ещё не создана.
      </p>
      <Link to="/app" className="mt-2 text-sm font-medium text-accent hover:underline">
        Вернуться на дашборд
      </Link>
    </div>
  );
}
