import {
  ArrowRight,
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  Check,
  Code2,
  Download,
  Globe2,
  GraduationCap,
  LayoutDashboard,
  Link2,
  MessageSquare,
  Monitor,
  Network,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Timer,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { APP_VERSION, links } from "./config";

function WebAppButton({
  small = false,
  label = "Открыть веб-версию",
}: {
  small?: boolean;
  label?: string;
}) {
  if (links.webApp) {
    return (
      <a
        className={`btn btn-primary${small ? " btn-sm" : ""}`}
        href={links.webApp}
        target="_blank"
        rel="noreferrer"
      >
        {label} <ArrowRight size={16} />
      </a>
    );
  }
  return (
    <button
      type="button"
      className={`btn btn-primary${small ? " btn-sm" : ""}`}
      disabled
      title="Веб-версия появится после развёртывания backend"
    >
      {label} <span className="badge-soon">скоро</span>
    </button>
  );
}

const FEATURES: Array<{
  icon: LucideIcon;
  title: string;
  text: string;
}> = [
  {
    icon: Users,
    title: "Учебные комнаты",
    text: "Совместные занятия с общим Pomodoro, ролями и статусами участников в реальном времени.",
  },
  {
    icon: BookOpen,
    title: "База знаний",
    text: "Заметки с форматированным редактором, тегами, автосохранением и публикацией.",
  },
  {
    icon: Network,
    title: "Граф знаний",
    text: "Связи между заметками превращаются в карту темы: видно, как понятия связаны.",
  },
  {
    icon: MessageSquare,
    title: "Структурные дискуссии",
    text: "Аргументы, контраргументы и источники в дереве, а не в бесконечном чате.",
  },
  {
    icon: BrainCircuit,
    title: "AI-конспекты",
    text: "Загрузите PDF или TXT — GigaChat выделит суть, понятия, вопросы и карточки.",
  },
  {
    icon: BarChart3,
    title: "Статистика обучения",
    text: "Реальные учебные сессии, активность по дням, категории и история занятий.",
  },
  {
    icon: Search,
    title: "Глобальный поиск",
    text: "Публичные заметки, комнаты, дискуссии и люди — в одном поиске.",
  },
  {
    icon: Bell,
    title: "Уведомления",
    text: "Ответы на аргументы, голоса и упоминания собраны в одном счётчике.",
  },
];

const FAQ = [
  {
    q: "Что такое STUDYSPACE?",
    a: "Образовательная платформа, которая объединяет совместную учёбу в комнатах, личную базу знаний, структурированные дискуссии и AI-конспекты. Один аккаунт для веба, Windows и Android.",
  },
  {
    q: "Это бесплатно?",
    a: "Да, основной функционал платформы бесплатный. Для AI-конспектов используется GigaChat, поэтому доступность зависит от настроек сервера и квот провайдера.",
  },
  {
    q: "На каких платформах доступно приложение?",
    a: "Веб-версия, приложение для Windows и Android. Все клиенты используют один backend и общую систему аккаунтов.",
  },
  {
    q: "Нужен ли аккаунт?",
    a: "Да. Аккаунт нужен для личных заметок, участия в комнатах и дискуссиях. Публичные заметки видны другим авторизованным пользователям.",
  },
  {
    q: "Как работает AI-конспект?",
    a: "Вы загружаете PDF или TXT. Сервер извлекает текст, разбивает его на фрагменты и последовательно отправляет в GigaChat. Результат можно отредактировать, выгрузить в Markdown или сохранить как заметку.",
  },
  {
    q: "Где хранятся данные?",
    a: "На сервере платформы в PostgreSQL. Документы для конспектов хранятся локально на сервере, а их текст отправляется в GigaChat для обработки.",
  },
];

function AppPreview() {
  return (
    <div className="app-window" aria-label="Предпросмотр интерфейса STUDYSPACE">
      <div className="window-bar">
        <span />
        <span />
        <span />
        <em>STUDYSPACE</em>
      </div>
      <div className="window-body">
        <aside className="mock-sidebar">
          <div className="mock-brand">
            <GraduationCap size={18} />
          </div>
          <span className="mock-nav is-active">
            <LayoutDashboard size={14} /> Дашборд
          </span>
          <span className="mock-nav">
            <Users size={14} /> Комнаты
          </span>
          <span className="mock-nav">
            <BookOpen size={14} /> Заметки
          </span>
          <span className="mock-nav">
            <MessageSquare size={14} /> Дискуссии
          </span>
          <span className="mock-nav">
            <BrainCircuit size={14} /> AI
          </span>
          <span className="mock-nav">
            <BarChart3 size={14} /> Статистика
          </span>
        </aside>
        <div className="mock-main">
          <p className="mock-date">6 декабря</p>
          <h3>Добрый вечер, @student</h3>
          <div className="mock-stats">
            <div>
              <span>За неделю</span>
              <strong>6 ч 40 мин</strong>
            </div>
            <div>
              <span>Сессии</span>
              <strong>11</strong>
            </div>
            <div>
              <span>Заметки</span>
              <strong>24</strong>
            </div>
          </div>
          <div className="mock-grid">
            <div className="mock-timer">
              <div className="mock-pill">
                <Timer size={12} /> Работа
              </div>
              <strong>24:12</strong>
              <div className="progress">
                <i style={{ width: "62%" }} />
              </div>
              <small>завершено 3 цикла</small>
            </div>
            <div className="mock-people">
              <span className="mock-label">В комнате</span>
              <div>
                <i className="dot on" /> @anna <em>Учусь</em>
              </div>
              <div>
                <i className="dot pause" /> @maks <em>Перерыв</em>
              </div>
              <div>
                <i className="dot on" /> @you <em>Учусь</em>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function RoomMock() {
  return (
    <div className="mock-card room-card">
      <div className="mock-card-head">
        <span>Помодоро</span>
        <span className="status-live">синхронизировано</span>
      </div>
      <div className="timer-tabs">
        <span className="is-active">Работа</span>
        <span>Перерыв</span>
        <span>Длинный</span>
      </div>
      <strong className="big-timer">24:12</strong>
      <div className="progress">
        <i style={{ width: "62%" }} />
      </div>
      <div className="room-members">
        <span className="mock-label">Участники</span>
        <div>
          <i className="dot on" /> @anna <em>Учусь</em>
        </div>
        <div>
          <i className="dot pause" /> @maks <em>Перерыв</em>
        </div>
        <div>
          <i className="dot away" /> @lena <em>Отошла</em>
        </div>
      </div>
      <div className="mock-actions">
        <span className="mock-btn primary">Старт</span>
        <span className="mock-btn">Сбросить</span>
      </div>
    </div>
  );
}

function GraphMock() {
  return (
    <div className="graph-mock" aria-label="Предпросмотр графа знаний">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <line x1="50" y1="52" x2="20" y2="22" />
        <line x1="50" y1="52" x2="78" y2="20" />
        <line x1="50" y1="52" x2="76" y2="80" />
      </svg>
      <span className="g-node g1">Динамическое программирование</span>
      <span className="g-node g2">Рекурсия</span>
      <span className="g-node g3">Мемоизация</span>
      <span className="g-node g4">Графы</span>
    </div>
  );
}

function DiscussionMock() {
  return (
    <div className="discussion-mock" aria-label="Предпросмотр дерева аргументов">
      <div className="arg-card">
        <div className="arg-head">
          <span className="stance pro">За</span>
          <span>@anna</span>
          <span className="arg-votes">12 голосов</span>
        </div>
        <p>ИИ помогает персонализировать обучение под темп ученика.</p>
        <div className="arg-children">
          <div className="arg-card is-con">
            <div className="arg-head">
              <span className="stance con">Против</span>
              <span>@maks</span>
              <span className="arg-votes">7 голосов</span>
            </div>
            <p>Готовые ответы могут снижать самостоятельность.</p>
            <div className="arg-children">
              <div className="arg-card is-neutral">
                <div className="arg-head">
                  <span className="stance neutral">Уточнение</span>
                  <span>@lena</span>
                </div>
                <p>Нужны задания, где ИИ помогает, но не решает вместо ученика.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function AiMock() {
  return (
    <div className="summary-mock" aria-label="Предпросмотр AI-конспекта">
      <div className="summary-head">
        <Sparkles size={16} />
        <span>Конспект: lecture.pdf</span>
      </div>
      <h4>Краткое содержание</h4>
      <p>
        Динамическое программирование разбивает задачу на подзадачи и сохраняет
        результаты, чтобы не вычислять их повторно.
      </p>
      <h4>Ключевые понятия</h4>
      <div className="chips">
        <span>Мемоизация</span>
        <span>Рекурсия</span>
        <span>Состояние</span>
      </div>
      <h4>Вопросы для самопроверки</h4>
      <ol>
        <li>Что такое состояние задачи?</li>
        <li>Зачем нужна мемоизация?</li>
      </ol>
      <div className="summary-actions">
        <span>Экспорт .md</span>
        <span>В заметки</span>
      </div>
    </div>
  );
}

function StatsMock() {
  const bars = [34, 58, 22, 76, 48, 88, 64];
  return (
    <div className="stats-mock" aria-label="Предпросмотр статистики">
      <div className="mock-stats">
        <div>
          <span>Всего</span>
          <strong>18 ч 20 мин</strong>
        </div>
        <div>
          <span>Сессии</span>
          <strong>42</strong>
        </div>
        <div>
          <span>Средняя</span>
          <strong>26 мин</strong>
        </div>
      </div>
      <div className="bars">
        {bars.map((height, index) => (
          <i key={index} style={{ height: `${height}%` }} />
        ))}
      </div>
      <div className="cats">
        <span>
          Программирование <b>54%</b>
        </span>
        <span>
          Математика <b>28%</b>
        </span>
        <span>
          Английский <b>18%</b>
        </span>
      </div>
    </div>
  );
}

function DownloadCard({
  icon: Icon,
  title,
  description,
  meta,
  url,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  meta: string;
  url?: string;
}) {
  return (
    <article className="download-card">
      <div className="download-icon">
        <Icon size={22} />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      <span className="download-meta">{meta}</span>
      <span className="version">Версия {APP_VERSION}</span>
      {url ? (
        <a className="btn btn-primary btn-sm" href={url} target="_blank" rel="noreferrer">
          Скачать <Download size={16} />
        </a>
      ) : (
        <button className="btn btn-secondary btn-sm" type="button" disabled>
          Скоро
        </button>
      )}
    </article>
  );
}

export default function App() {
  return (
    <div id="top">
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#top">
            <span className="brand-mark">
              <GraduationCap size={20} />
            </span>
            STUDYSPACE
          </a>
          <nav className="nav" aria-label="Основная навигация">
            <a href="#features">Возможности</a>
            <a href="#rooms">Комнаты</a>
            <a href="#knowledge">База знаний</a>
            <a href="#ai">AI</a>
            <a href="#download">Скачать</a>
          </nav>
          <WebAppButton small />
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow">Образовательная платформа</span>
              <h1>
                Учитесь вместе.
                <br />
                Собирайте знания.
                <br />
                <span className="accent">Думайте структурно.</span>
              </h1>
              <p className="lead">
                STUDYSPACE объединяет совместные занятия, личную базу знаний,
                аргументированные дискуссии и AI-конспекты. Один аккаунт для веба,
                Windows и Android.
              </p>
              <div className="hero-actions">
                <WebAppButton />
                <a className="btn btn-secondary" href="#features">
                  Смотреть возможности
                </a>
              </div>
              <ul className="hero-meta">
                <li>
                  <Globe2 size={16} /> Веб
                </li>
                <li>
                  <Monitor size={16} /> Windows
                </li>
                <li>
                  <Smartphone size={16} /> Android
                </li>
                <li>
                  <ShieldCheck size={16} /> Единый аккаунт
                </li>
              </ul>
            </div>
            <div className="hero-visual">
              <AppPreview />
              <p className="caption">Предпросмотр интерфейса</p>
            </div>
          </div>
        </section>

        <section className="section" id="features">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Возможности</span>
              <h2>Одно пространство для учёбы и знаний</h2>
              <p>
                Не набор разрозненных инструментов, а связанная среда: комнаты,
                заметки, дискуссии и AI работают вместе.
              </p>
            </div>
            <div className="feature-grid">
              {FEATURES.map(({ icon: Icon, title, text }) => (
                <article className="feature-card" key={title}>
                  <span className="feature-icon">
                    <Icon size={20} />
                  </span>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section section-alt" id="rooms">
          <div className="container split">
            <div className="split-copy">
              <span className="eyebrow">Совместная учёба</span>
              <h2>Комнаты с общим таймером</h2>
              <p>
                Соберите друзей или однокурсников в одной комнате. Все видят один
                Pomodoro, статусы и участников — сервер остаётся источником истины.
              </p>
              <ul className="check-list">
                <li>
                  <Check size={16} /> Общий таймер 25/5/15 с настройкой интервалов
                </li>
                <li>
                  <Check size={16} /> Роли владельца, модератора и участника
                </li>
                <li>
                  <Check size={16} /> Статусы «Учусь», «Перерыв», «Отошёл»
                </li>
                <li>
                  <Check size={16} /> История реальных учебных сессий
                </li>
              </ul>
            </div>
            <div className="split-visual">
              <RoomMock />
              <p className="caption">Предпросмотр интерфейса</p>
            </div>
          </div>
        </section>

        <section className="section" id="knowledge">
          <div className="container split reverse">
            <div className="split-copy">
              <span className="eyebrow">База знаний</span>
              <h2>Заметки, которые связаны между собой</h2>
              <p>
                Пишите конспекты в редакторе, добавляйте теги и связывайте заметки.
                Граф показывает структуру темы и помогает увидеть пробелы.
              </p>
              <ul className="check-list">
                <li>
                  <Check size={16} /> Форматированный редактор и автосохранение
                </li>
                <li>
                  <Check size={16} /> Теги, поиск и публичные заметки
                </li>
                <li>
                  <Check size={16} /> Связи между заметками и граф знаний
                </li>
                <li>
                  <Check size={16} /> Импорт и экспорт Markdown
                </li>
              </ul>
            </div>
            <div className="split-visual">
              <GraphMock />
              <div className="note-chip">
                <Link2 size={14} /> Связанные заметки: рекурсия, мемоизация, графы
              </div>
              <p className="caption">Предпросмотр интерфейса</p>
            </div>
          </div>
        </section>

        <section className="section section-alt" id="discussions">
          <div className="container split">
            <div className="split-copy">
              <span className="eyebrow">Дискуссии</span>
              <h2>Обсуждение как дерево аргументов</h2>
              <p>
                Вместо бесконечного чата — структура: тезис, контраргумент, уточнение.
                Можно голосовать, добавлять источники и видеть, откуда растёт спор.
              </p>
              <ul className="check-list">
                <li>
                  <Check size={16} /> Позиции «За», «Против», «Уточнение»
                </li>
                <li>
                  <Check size={16} /> Контраргументы и ограничение глубины
                </li>
                <li>
                  <Check size={16} /> Голосование и источники
                </li>
                <li>
                  <Check size={16} /> Сортировка по популярности и времени
                </li>
              </ul>
            </div>
            <div className="split-visual">
              <DiscussionMock />
              <p className="caption">Пример интерфейса</p>
            </div>
          </div>
        </section>

        <section className="section" id="ai">
          <div className="container split reverse">
            <div className="split-copy">
              <span className="eyebrow">AI-конспекты</span>
              <h2>Из PDF в структурированный конспект</h2>
              <p>
                Загрузите учебный материал — GigaChat выделит главное, объяснит
                понятия, подготовит вопросы и карточки. Результат можно править и
                сохранить в базу знаний.
              </p>
              <ul className="check-list">
                <li>
                  <Check size={16} /> PDF и TXT до 20 МБ
                </li>
                <li>
                  <Check size={16} /> Разбиение больших документов на части
                </li>
                <li>
                  <Check size={16} /> Редактирование и экспорт Markdown
                </li>
                <li>
                  <Check size={16} /> Создание заметки из конспекта
                </li>
              </ul>
            </div>
            <div className="split-visual">
              <AiMock />
              <p className="caption">Пример конспекта</p>
            </div>
          </div>
        </section>

        <section className="section section-alt" id="stats">
          <div className="container split">
            <div className="split-copy">
              <span className="eyebrow">Прогресс</span>
              <h2>Статистика, которой можно доверять</h2>
              <p>
                Учитываются только реальные завершённые сессии в комнатах. Видно,
                сколько вы учились, как распределяется время и что было в последние
                занятия.
              </p>
              <ul className="check-list">
                <li>
                  <Check size={16} /> Время за день, неделю и месяц
                </li>
                <li>
                  <Check size={16} /> Средняя длительность сессии
                </li>
                <li>
                  <Check size={16} /> Распределение по категориям
                </li>
                <li>
                  <Check size={16} /> История занятий по комнатам
                </li>
              </ul>
            </div>
            <div className="split-visual">
              <StatsMock />
              <p className="caption">Предпросмотр интерфейса</p>
            </div>
          </div>
        </section>

        <section className="section" id="download">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Скачать</span>
              <h2>STUDYSPACE на вашем устройстве</h2>
              <p>
                Все клиенты используют один backend и общий аккаунт. Установщики
                публикуются в GitHub Releases после сборки.
              </p>
            </div>
            <div className="download-grid">
              <DownloadCard
                icon={Globe2}
                title="Веб-версия"
                description="Открывается в браузере, ничего устанавливать не нужно."
                meta="Браузер · компьютер и планшет"
                url={links.webApp || undefined}
              />
              <DownloadCard
                icon={Monitor}
                title="Windows"
                description="Установочный файл для Windows 10 и 11."
                meta="x64 · NSIS-установщик"
                url={links.windows || undefined}
              />
              <DownloadCard
                icon={Smartphone}
                title="Android"
                description="APK для установки на телефон или планшет."
                meta="Android 8+ · APK"
                url={links.android || undefined}
              />
            </div>
            <p className="download-note">
              Пока релиз не опубликован, кнопки неактивны — мы не показываем
              фиктивные ссылки. Следить за сборками можно на{" "}
              <a href={links.releases} target="_blank" rel="noreferrer">
                странице релизов
              </a>
              .
            </p>
          </div>
        </section>

        <section className="section section-alt" id="faq">
          <div className="container narrow">
            <div className="section-head">
              <span className="eyebrow">FAQ</span>
              <h2>Частые вопросы</h2>
            </div>
            <div className="faq">
              {FAQ.map((item) => (
                <details key={item.q}>
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="cta">
          <div className="container cta-inner">
            <div>
              <h2>Готовы учиться вместе?</h2>
              <p>
                Создайте комнату, соберите материалы и обсудите сложную тему — в
                одном пространстве.
              </p>
            </div>
            <div className="cta-actions">
              <WebAppButton />
              <a className="btn btn-secondary" href="#download">
                Скачать приложение
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <span className="brand">
              <span className="brand-mark">
                <GraduationCap size={18} />
              </span>
              STUDYSPACE
            </span>
            <p>Совместная учёба, база знаний, дискуссии и AI-конспекты.</p>
          </div>
          <nav className="footer-links" aria-label="Ссылки">
            <a href={links.repo} target="_blank" rel="noreferrer">
              <Code2 size={16} /> GitHub
            </a>
            <a href={links.releases} target="_blank" rel="noreferrer">
              Релизы
            </a>
            <a href={`${links.repo}#readme`} target="_blank" rel="noreferrer">
              Документация
            </a>
          </nav>
        </div>
        <div className="container footer-bottom">
          <span>© 2026 STUDYSPACE</span>
          <span>Версия {APP_VERSION}</span>
        </div>
      </footer>
    </div>
  );
}
