import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { useAuthStore } from "../../stores/auth";
import { toast } from "../../stores/toast";
import { AuthLayout } from "./AuthLayout";

interface FormState {
  username: string;
  email: string;
  password: string;
  password_confirm: string;
}

const initialForm: FormState = {
  username: "",
  email: "",
  password: "",
  password_confirm: "",
};

export function RegisterPage() {
  const navigate = useNavigate();
  const status = useAuthStore((state) => state.status);
  const register = useAuthStore((state) => state.register);
  const [form, setForm] = useState<FormState>(initialForm);
  const [errors, setErrors] = useState<Partial<FormState>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === "authenticated") {
    return <Navigate to="/app" replace />;
  }

  const update = (field: keyof FormState) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [field]: event.target.value }));

  const validate = (): boolean => {
    const next: Partial<FormState> = {};
    if (form.username.trim().length < 3) {
      next.username = "Минимум 3 символа";
    } else if (!/^[a-zA-Z0-9_]+$/.test(form.username.trim())) {
      next.username = "Только латинские буквы, цифры и _";
    }
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      next.email = "Введите корректный email";
    }
    if (form.password.length < 8) {
      next.password = "Минимум 8 символов";
    }
    if (form.password_confirm !== form.password) {
      next.password_confirm = "Пароли не совпадают";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!validate()) {
      return;
    }
    setSubmitting(true);
    try {
      await register({
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        password_confirm: form.password_confirm,
      });
      toast.success("Аккаунт создан");
      navigate("/app", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось зарегистрироваться");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Создание аккаунта"
      subtitle="Один аккаунт для веба, Windows и Android."
      footer={
        <>
          Уже есть аккаунт?{" "}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Войти
          </Link>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
        <Input
          label="Имя пользователя"
          name="username"
          autoComplete="username"
          required
          value={form.username}
          onChange={update("username")}
          error={errors.username}
          hint="Латиница, цифры и _, от 3 до 32 символов"
          placeholder="studyfan"
        />
        <Input
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={update("email")}
          error={errors.email}
          placeholder="you@example.com"
        />
        <Input
          label="Пароль"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          value={form.password}
          onChange={update("password")}
          error={errors.password}
          placeholder="Минимум 8 символов"
        />
        <Input
          label="Подтверждение пароля"
          name="password_confirm"
          type="password"
          autoComplete="new-password"
          required
          value={form.password_confirm}
          onChange={update("password_confirm")}
          error={errors.password_confirm}
          placeholder="Повторите пароль"
        />
        {error ? (
          <p className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
            {error}
          </p>
        ) : null}
        <Button type="submit" loading={submitting} className="mt-2 w-full">
          Зарегистрироваться
        </Button>
      </form>
    </AuthLayout>
  );
}
