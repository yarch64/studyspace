import { useState } from "react";

import { Button } from "../../components/ui/Button";
import { Card, CardHeader } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { ApiError, apiFetch } from "../../lib/api";
import { useAuthStore } from "../../stores/auth";
import { toast } from "../../stores/toast";
import type { User } from "../../types/api";

export function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const setUser = useAuthStore((state) => state.setUser);
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url ?? "");
  const [bio, setBio] = useState(user?.bio ?? "");
  const [saving, setSaving] = useState(false);

  if (!user) {
    return null;
  }

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<User>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({
          avatar_url: avatarUrl.trim() || null,
          bio: bio.trim() || null,
        }),
      });
      setUser(updated);
      toast.success("Профиль сохранён");
    } catch (error) {
      if (error instanceof ApiError) {
        toast.error(error.detail);
      } else {
        toast.error("Не удалось сохранить профиль");
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Профиль</h1>
        <p className="mt-1 text-sm text-muted">
          Публичная информация, которую видят другие участники.
        </p>
      </div>

      <Card>
        <CardHeader title="Учётная запись" subtitle="Основные данные аккаунта" />
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Имя пользователя</dt>
            <dd className="mt-0.5 font-medium">@{user.username}</dd>
          </div>
          <div>
            <dt className="text-muted">Email</dt>
            <dd className="mt-0.5 font-medium">{user.email}</dd>
          </div>
          <div>
            <dt className="text-muted">Дата регистрации</dt>
            <dd className="mt-0.5 font-medium">
              {new Intl.DateTimeFormat("ru-RU", { dateStyle: "long" }).format(
                new Date(user.created_at),
              )}
            </dd>
          </div>
        </dl>
      </Card>

      <Card>
        <CardHeader
          title="Публичный профиль"
          subtitle="Аватар и краткое описание видят другие пользователи"
        />
        <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
          <Input
            label="Ссылка на аватар"
            name="avatar_url"
            type="url"
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
            placeholder="https://example.com/avatar.png"
            hint="Необязательно. Прямая ссылка на изображение."
          />
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="font-medium">О себе</span>
            <textarea
              name="bio"
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Чем вы занимаетесь и что изучаете"
              className="w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-fg outline-none transition-colors placeholder:text-muted/70 focus:border-accent"
            />
            <span className="text-xs text-muted">{bio.length}/500</span>
          </label>
          <div className="flex justify-end">
            <Button type="submit" loading={saving}>
              Сохранить
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
