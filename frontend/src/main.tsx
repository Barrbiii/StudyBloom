import { apiFetch } from './api';
import React from 'react';
import { CreateIntent } from './CreateIntent';
import { filterTasks, TaskFilter } from './taskFilters';
import { PersonalExport } from './PersonalExport';
import { RecurringTasks } from './RecurringTasks';
import { Subtasks } from './Subtasks';
import { LessonsProvider } from './Lessons';
import { Insights } from './Insights';
import { Habits } from './Habits';
import { Pomodoro } from './Pomodoro';
import { Timetable } from './Timetable';
import { AuthGate } from './AuthGate';
import { createRoot } from 'react-dom/client';
import './style.css';
import { Calendar } from './Calendar';
import { BloomMark, FlowerSprig } from './Decorations';
import { dateKey, parseDate } from './calendarDates';

type Task = { id: number; title: string; completed: boolean; priority?: string };
type Subject = { id: number; name: string; color: string };
type Deadline = { id: number; title: string; due_date: string; subject_id: number };
const API = '/api/tasks';

function App() {
  const taskIntent=React.useRef(new CreateIntent()),subjectIntent=React.useRef(new CreateIntent()),deadlineIntent=React.useRef(new CreateIntent());
  const [tasks, setTasks] = React.useState<Task[]>([]);
  const [search, setSearch] = React.useState('');
  const [statusFilter, setStatusFilter] = React.useState<TaskFilter>('all');
  const [priorityFilter, setPriorityFilter] = React.useState('');
  const [newPriority, setNewPriority] = React.useState('normal');
  const [draft, setDraft] = React.useState('');
  const [subjects, setSubjects] = React.useState<Subject[]>([]);
  const [deadlines, setDeadlines] = React.useState<Deadline[]>([]);
  const [subjectDraft, setSubjectDraft] = React.useState('');
  const [deadlineDraft, setDeadlineDraft] = React.useState('');
  const [deadlineDate, setDeadlineDate] = React.useState('');
  const [selectedSubject, setSelectedSubject] = React.useState('');
  const [error, setError] = React.useState('');
  const [loading, setLoading] = React.useState(true);
  const [taskSaving,setTaskSaving]=React.useState(false),[subjectSaving,setSubjectSaving]=React.useState(false),[deadlineSaving,setDeadlineSaving]=React.useState(false);

  const [taskLoadError,setTaskLoadError]=React.useState('');
  const [studyLoadError,setStudyLoadError]=React.useState('');
  const taskLoadToken=React.useRef(0),studyLoadToken=React.useRef(0);
  async function loadTasks() {
    const token=++taskLoadToken.current;
    try {
      const response=await apiFetch(API);if(!response.ok)throw Error();
      const data:Task[]=await response.json();
      if(token===taskLoadToken.current){setTasks(data);setTaskLoadError('');}
    }catch{if(token===taskLoadToken.current)setTaskLoadError('Не удалось подключиться к серверу задач.');}
    finally{if(token===taskLoadToken.current)setLoading(false);}
  }
  async function loadStudy() {
    const token=++studyLoadToken.current;
    try {
      const responses=await Promise.all([apiFetch('/api/subjects'),apiFetch('/api/deadlines')]);
      if(responses.some(r=>!r.ok))throw Error();
      const nextSubjects:Subject[]=await responses[0].json();
      const nextDeadlines:Deadline[]=await responses[1].json();
      if(token!==studyLoadToken.current)return;
      setSubjects(nextSubjects);setDeadlines(nextDeadlines);setStudyLoadError('');
      setSelectedSubject(current=>nextSubjects.some(s=>String(s.id)===current)?current:String(nextSubjects[0]?.id||''));
    }catch{if(token===studyLoadToken.current)setStudyLoadError('Не удалось загрузить предметы и дедлайны.');}
  }
  React.useEffect(()=>{void loadTasks();void loadStudy();return()=>{taskLoadToken.current++;studyLoadToken.current++;};},[]);

  async function addSubject(event: React.FormEvent) {
    event.preventDefault();
    if (subjectSaving || !subjectDraft.trim()) return;
    setSubjectSaving(true);
    setError('');
    try {
      const response = await apiFetch('/api/subjects', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...subjectIntent.current.headers('/api/subjects',JSON.stringify({name:subjectDraft.trim()})) },
        body: JSON.stringify({ name: subjectDraft.trim() }),
      });
      if (!response.ok) throw new Error();
      subjectIntent.current.reset();
      setSubjectDraft('');
      await loadStudy();
    } catch { setError('Не удалось добавить предмет.'); }
    finally { setSubjectSaving(false); }
  }

  async function addDeadline(event: React.FormEvent) {
    event.preventDefault();
    if (deadlineSaving || !deadlineDraft.trim() || !deadlineDate || !selectedSubject) return;
    setDeadlineSaving(true);
    setError('');
    try {
      const response = await apiFetch('/api/deadlines', {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...deadlineIntent.current.headers('/api/deadlines',JSON.stringify({title:deadlineDraft.trim(),due_date:deadlineDate,subject_id:Number(selectedSubject)})) },
        body: JSON.stringify({
          title: deadlineDraft.trim(), due_date: deadlineDate,
          subject_id: Number(selectedSubject),
        }),
      });
      if (!response.ok) throw new Error();
      deadlineIntent.current.reset();
      setDeadlineDraft('');
      setDeadlineDate('');
      await loadStudy();
    } catch { setError('Не удалось добавить дедлайн.'); }
    finally { setDeadlineSaving(false); }
  }

  async function deleteDeadline(id: number) {
    setError('');
    try {
      const response = await apiFetch(`/api/deadlines/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error();
      await loadStudy();
    } catch { setError('Не удалось удалить дедлайн.'); }
  }

  async function addTask(event: React.FormEvent) {
    event.preventDefault();
    const title = draft.trim();
    if (taskSaving || !title) return;
    setTaskSaving(true);
    setError('');
    try {
      const response = await apiFetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...taskIntent.current.headers(API,JSON.stringify({title,priority:newPriority})) },
        body: JSON.stringify({ title, priority: newPriority }),
      });
      if (!response.ok) throw new Error();
      taskIntent.current.reset();
      setDraft('');
      await loadTasks();
    } catch {
      setError('Не удалось добавить задачу.');
    } finally { setTaskSaving(false); }
  }

  async function toggleTask(task: Task) {
    setError('');
    try {
      const response = await apiFetch(`${API}/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !task.completed }),
      });
      if (!response.ok) throw new Error();
      await loadTasks();
    } catch {
      setError('Не удалось изменить задачу.');
    }
  }

  async function removeTask(task: Task) {
    setError('');
    try {
      const response = await apiFetch(`${API}/${task.id}`, { method: 'DELETE' });
      if (response.status === 409) { setError('Сначала удали шаги задачи: чек-лист сохранён.'); return; }
      if (!response.ok) throw new Error();
      await loadTasks();
    } catch {
      setError('Не удалось удалить задачу.');
    }
  }

  async function changePriority(task: Task, priority: string) {
    setError('');
    try {
      const response = await apiFetch(`${API}/${task.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ priority }) });
      if (!response.ok) throw Error();
      await loadTasks();
    } catch { setError('Не удалось изменить приоритет.'); }
  }
  const visibleTasks = filterTasks(tasks, search, statusFilter, priorityFilter);
  function exportTasks() {
    const blob = new Blob([JSON.stringify(visibleTasks.map(({ id, title, completed, priority }) => ({ id, title, completed, priority: priority || 'normal' })), null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url; link.download = `studybloom-tasks-${dateKey(new Date())}.json`;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const completed = tasks.filter(task => task.completed).length;
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  const today = dateKey(new Date());
  const upcoming = deadlines.filter(deadline => deadline.due_date >= today);
  const nearest = upcoming[0];

  return <div className="app-shell">
    <a className="skip-link" href="#overview">Перейти к содержимому</a>
    <aside className="sidebar" aria-label="StudyBloom">
      <a href="#overview" className="brand"><BloomMark /><span>StudyBloom<small>место для твоего роста</small></span></a>
      <p className="nav-caption">ТВОЙ ЕЖЕДНЕВНИК</p>
      <nav aria-label="Основная навигация">
        <a href="#overview"><span aria-hidden="true">⌂</span>Обзор</a>
        <a href="#tasks"><span aria-hidden="true">✓</span>Мои задачи</a>
        <a href="#analytics"><span aria-hidden="true">▥</span>Аналитика</a>
        <a href="#recurring"><span aria-hidden="true">↻</span>Повторения</a>
        <a href="#habits"><span aria-hidden="true">❀</span>Привычки</a>
        <a href="#pomodoro"><span aria-hidden="true">◴</span>Pomodoro</a>
        <a href="#timetable"><span aria-hidden="true">▤</span>Расписание</a>
        <a href="#calendar"><span aria-hidden="true">▦</span>Календарь</a>
        <a href="#subjects"><span aria-hidden="true">♧</span>Предметы</a>
        <a href="#deadlines"><span aria-hidden="true">◷</span>Дедлайны</a>
      </nav>
      <div className="sidebar-note"><FlowerSprig /><p>Расцветай<br /><em>в своём темпе.</em></p><span>один маленький шаг за раз</span></div>
      <small className="sidebar-footer">С заботой о твоих планах ♡</small>
    </aside>
    <main id="overview">
      <header className="page-header"><span className="eyebrow">ПЛАНИРУЙ · УЧИСЬ · РАСЦВЕТАЙ</span><time dateTime={today}>{new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'long' })}</time></header>
      <section className="hero">
        <div><p className="eyebrow">ТВОЯ НОВАЯ СТРАНИЦА</p><h1>Большие мечты.<br /><em>Маленькие шаги.</em></h1><p className="hero-description">Освободи место для важного. Собери задачи и учебные планы<br className="desktop-break" /> в одном уютном месте — и двигайся в своём ритме.</p><a className="primary-link" href="#tasks">Запланировать день <span aria-hidden="true">↗</span></a></div>
        <div className="hero-art" aria-hidden="true"><span className="art-caption">a little progress, every day</span><FlowerSprig /><span className="art-star">✧</span><span className="art-heart">♡</span></div>
      </section>
      {error && <p role="alert" className="error-banner">{error}</p>}
      {taskLoadError && <p role="alert" className="error-banner">{taskLoadError} <button type="button" onClick={()=>void loadTasks()}>Повторить загрузку задач</button></p>}
      {studyLoadError && <p role="alert" className="error-banner">{studyLoadError} <button type="button" onClick={()=>void loadStudy()}>Повторить загрузку предметов и дедлайнов</button></p>}
      <section className="overview-grid" aria-label="Обзор планов">
        <article className="overview-card"><span className="card-kicker">МАЛЕНЬКИЕ ПОБЕДЫ</span><div className="stat-value">{loading ? '…' : taskLoadError ? 'Нет данных' : `${completed} / ${tasks.length}`}<span>задач выполнено</span></div>{!loading&&!taskLoadError&&<div className="progress-track" role="progressbar" aria-label="Выполненные задачи" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></div>}<p>{taskLoadError ? 'Повтори загрузку, чтобы увидеть прогресс.' : tasks.length ? 'Каждая галочка — ещё один шаг вперёд.' : 'Всё начинается с первой маленькой задачи.'}</p></article>
        <article className="overview-card next-deadline"><span className="card-kicker">НА ГОРИЗОНТЕ</span><h2>{studyLoadError ? 'Дедлайны недоступны' : nearest?.title || 'Место для новых планов'}</h2><p>{studyLoadError ? 'Повтори загрузку предметов и дедлайнов.' : nearest ? `${subjects.find(subject => subject.id === nearest.subject_id)?.name || 'Предмет'} · ${parseDate(nearest.due_date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : 'Добавь дедлайн — мы сохраним его в календаре.'}</p><a href="#deadlines">{nearest ? 'Открыть дедлайны' : 'Добавить дедлайн'} <span aria-hidden="true">↗</span></a></article>
      </section>
      <Insights />
      <div className="planner-grid">
    <section className="panel tasks-panel" id="tasks">
      <div className="panel-heading"><div><p className="card-kicker">ШАГ ЗА ШАГОМ</p><h2>Мои задачи</h2></div><span className="count-badge">{taskLoadError ? '—' : tasks.length}</span></div>
      <div className="task-filters">
        <input type="search" aria-label="Поиск задач" placeholder="Найти задачу…" value={search} onChange={e => setSearch(e.target.value)} />
        <select aria-label="Статус задач" value={statusFilter} onChange={e => setStatusFilter(e.target.value as TaskFilter)}><option value="all">Все задачи</option><option value="active">Активные</option><option value="completed">Выполненные</option></select>
        <select aria-label="Фильтр приоритета" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)}><option value="">Любой приоритет</option><option value="high">Высокий</option><option value="normal">Обычный</option><option value="low">Низкий</option></select>
        <button type="button" onClick={() => { setSearch(''); setStatusFilter('all'); setPriorityFilter(''); }}>Сбросить фильтры</button>
      </div>
      <p className="note">Показано {visibleTasks.length} из {tasks.length}</p>
      <button type="button" disabled={!visibleTasks.length} onClick={exportTasks}>Экспорт показанных задач</button>
      <form onSubmit={addTask} aria-label="Новая задача" aria-busy={taskSaving}>
        <input required maxLength={255} readOnly={taskSaving} aria-label="Название задачи" placeholder="Добавить задачу..." value={draft} onChange={e => setDraft(e.target.value)} />
        <select disabled={taskSaving} aria-label="Приоритет новой задачи" value={newPriority} onChange={e => setNewPriority(e.target.value)}><option value="high">Высокий</option><option value="normal">Обычный</option><option value="low">Низкий</option></select>
        <button type="submit" disabled={taskSaving || !draft.trim()}>Добавить +</button>
      </form>
      {loading && <p className="note">Загружаем задачи...</p>}
      {!loading && !taskLoadError && tasks.length === 0 && <p className="note">Пока нет задач. Добавь первую 🌸</p>}
      {!loading && !taskLoadError && tasks.length > 0 && visibleTasks.length === 0 && <p className="note">Нет задач по выбранным условиям.</p>}
      {visibleTasks.map(task => <div key={task.id} className={task.completed ? 'task done' : 'task'}>
        <label>
          <input type="checkbox" checked={task.completed} onChange={() => void toggleTask(task)} />
          <span>{task.title}</span>
        </label>
        <select aria-label={`Приоритет: ${task.title}`} value={task.priority || 'normal'} onChange={e => void changePriority(task, e.target.value)}><option value="high">Высокий</option><option value="normal">Обычный</option><option value="low">Низкий</option></select>
        <button type="button" className="delete-task" aria-label={`Удалить: ${task.title}`} onClick={() => void removeTask(task)}>×</button>
        <Subtasks taskId={task.id} title={task.title} />
      </div>)}
      <p className="panel-footnote">Не обязательно успеть всё. Начни с самого важного.</p>
    </section>
    <section className="panel subjects-panel" id="subjects">
      <p className="card-kicker">ТВОЙ УЧЕБНЫЙ МИР</p><h2>Мои предметы</h2>
      <form onSubmit={addSubject} aria-label="Новый предмет" aria-busy={subjectSaving}>
        <input required maxLength={120} readOnly={subjectSaving} aria-label="Название предмета" placeholder="Например, математика" value={subjectDraft} onChange={e => setSubjectDraft(e.target.value)} />
        <button type="submit" disabled={subjectSaving || !subjectDraft.trim()}>Добавить предмет</button>
      </form>
      <div className="subject-list">
        {subjects.map(subject => <span className="subject-chip" key={subject.id}>
          <span className="subject-dot" style={{ background: subject.color }} />{subject.name}
        </span>)}
      </div>
      {!studyLoadError && subjects.length === 0 && <p className="note">Добавь предмет, чтобы назначать дедлайны.</p>}
    </section>
    <section className="panel deadlines-panel" id="deadlines">
      <p className="card-kicker">ВСЕМУ СВОЁ ВРЕМЯ</p><h2>Дедлайны</h2>
      <form onSubmit={addDeadline} className="deadline-form" aria-label="Новый дедлайн" aria-busy={deadlineSaving}>
        <input required maxLength={255} readOnly={deadlineSaving} aria-label="Название дедлайна" placeholder="Что нужно сдать?" value={deadlineDraft} onChange={e => setDeadlineDraft(e.target.value)} />
        <input readOnly={deadlineSaving} aria-label="Дата дедлайна" type="date" value={deadlineDate} onChange={e => setDeadlineDate(e.target.value)} required />
        <select disabled={deadlineSaving} aria-label="Предмет" value={selectedSubject} onChange={e => setSelectedSubject(e.target.value)} required>
          <option value="">Выбери предмет</option>
          {subjects.map(subject => <option value={subject.id} key={subject.id}>{subject.name}</option>)}
        </select>
        <button type="submit" disabled={deadlineSaving || subjects.length === 0 || !deadlineDraft.trim()}>Добавить</button>
      </form>
      {deadlines.map(deadline => <div className="deadline-row" key={deadline.id}>
        <span><strong>{deadline.title}</strong><small>{subjects.find(s => s.id === deadline.subject_id)?.name || 'Предмет удалён'} · {parseDate(deadline.due_date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</small></span>
        <button type="button" className="delete-task" aria-label={`Удалить дедлайн: ${deadline.title}`} onClick={() => void deleteDeadline(deadline.id)}>×</button>
      </div>)}
      {!studyLoadError && deadlines.length === 0 && <p className="note">Пока нет дедлайнов. Можно выдохнуть 🌷</p>}
    </section>
    </div>
    <RecurringTasks onGenerated={loadTasks} />
    <Habits />
    <Pomodoro />
      <Timetable subjects={subjects} />
    <div id="calendar"><Calendar subjects={subjects} deadlines={deadlines} onSaved={loadStudy} /></div>
    <PersonalExport />
    <footer><BloomMark /><span>Пусть твои планы расцветают.</span><small>StudyBloom · твой уютный ежедневник</small></footer>
  </main></div>;
}

createRoot(document.getElementById('root')!).render(<AuthGate><LessonsProvider><App /></LessonsProvider></AuthGate>);
