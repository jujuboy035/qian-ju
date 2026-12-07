'use client';

import { useCallback, useEffect, useState } from 'react';
import { clearPlaceSession } from '@/lib/place-session';
import {
  activityTargetFromParams,
  type ActivityTarget,
} from '@/lib/notification-target';
import { getTodoItems, type TodoId } from '@/models/todo-items';
import { journalRequest } from '@/models/journal-api';

type Records = Record<string, any>;
type SavedRecord = { id: string; record: unknown };
type CalendarChange = SavedRecord & {
  deleted?: boolean;
  clearedPlan?: boolean;
  sourcePlanId?: string;
  sourcePlan?: unknown;
};

/** 管理登录、导航、异步操作和页面间共用的手账记录。 */
export function useJournalPage() {
  const [user, setUser] = useState('');
  const [name, setName] = useState('AccountA');
  const [ready, setReady] = useState(false);
  const [data, setData] = useState<Records>({});
  const [tab, setTab] = useState('home');
  const [mapStarted, setMapStarted] = useState(false);
  const [err, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('yet');
  const [selectedTodo, selectTodo] = useState<TodoId | null>(null);
  const [addingTodo, setAddingTodo] = useState(false);
  const [revealTodo, setRevealTodo] = useState<TodoId | null>(null);
  const [todoSearch, setTodoSearch] = useState('');
  const [activityTarget, setActivityTarget] = useState<ActivityTarget | null>(
    null,
  );

  const load = useCallback(
    async () => setData(await journalRequest<Records>('records')),
    [],
  );
  useEffect(() => {
    // 推送通知可打开指定页面、分类事件和评论。
    const params = new URLSearchParams(window.location.search);
    const target = params.get('tab');
    setActivityTarget(activityTargetFromParams(params) || null);
    if (
      target &&
      [
        'home',
        'questions',
        'list',
        'love',
        'map',
        'memories',
        'letters',
      ].includes(target)
    )
      setTab(target);
  }, []);
  useEffect(() => {
    journalRequest<{ name: string }>('me')
      .then(({ name }) => {
        setUser(name);
        void load().catch(() => {});
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, [load]);
  useEffect(() => {
    if (tab === 'map' && user) setMapStarted(true);
  }, [tab, user]);
  useEffect(() => {
    if (!user) {
      setMapStarted(false);
      clearPlaceSession();
    }
  }, [user]);
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => void load().catch(() => {}), 30000);
    return () => clearInterval(interval);
  }, [load, user]);

  async function action(run: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await run();
    } catch (error) {
      setError(
        error instanceof Error ? error.message : '保存失败，请稍后重试。',
      );
    } finally {
      setBusy(false);
    }
  }

  function goTo(value: string) {
    setTab(value);
    window.scrollTo(0, 0);
  }

  function openNotification(value: string, target?: ActivityTarget | null) {
    setActivityTarget(target ? { ...target, requestKey: Date.now() } : null);
    goTo(value === 'tasks' ? 'home' : value);
  }

  function openNavigation(value: string) {
    setActivityTarget(null);
    goTo(value);
  }

  async function completeLogin(account: string) {
    await load();
    setUser(account);
    setError('');
  }

  function signOut() {
    return action(async () => {
      await journalRequest('logout', {});
      setUser('');
    });
  }

  function applyRecord(result: SavedRecord) {
    setData((current) => ({ ...current, [result.id]: result.record }));
  }

  function applyCalendarChange(result: CalendarChange) {
    setData((current) => {
      const next = { ...current };
      if (result.deleted) delete next[result.id];
      else next[result.id] = result.record;
      // 清除归档前的旧计划；保留此期间已经更新的版本。
      const sourceKey = result.sourcePlanId || 'date';
      if (
        result.clearedPlan &&
        JSON.stringify(current[sourceKey]) === JSON.stringify(result.sourcePlan)
      )
        delete next[sourceKey];
      return next;
    });
  }

  function saveTodoOrder(order: TodoId[]) {
    return action(async () => {
      await journalRequest('records', { id: 'todo-order', value: order });
      applyRecord({ id: 'todo-order', record: order });
    });
  }

  function applyNewTodo({ item }: { item: { id: TodoId } }) {
    applyRecord({ id: 'todo-item:' + item.id, record: item });
    setFilter('yet');
    setTodoSearch('');
    setRevealTodo(item.id);
    // 等待新增卡片渲染，再在 iPhone 上把它滚动到可见区域。
    setTimeout(
      () =>
        document
          .querySelector(`[data-todo-id="${item.id}"]`)
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      0,
    );
  }

  function applyTodoCompletion(result: {
    todoId: TodoId;
    record: unknown;
    photoId: string;
    photo: unknown;
  }) {
    setData((current) => ({
      ...current,
      ['todo:' + result.todoId]: result.record,
      ['photo:' + result.photoId]: result.photo,
    }));
  }

  async function undoTodo(todoId: TodoId) {
    const result = await journalRequest<
      SavedRecord & { removedPhotoIds?: string[] }
    >('undo-todo', {
      id: todoId,
      photoId: data['todo:' + todoId]?.photoId,
    });
    setData((current) => {
      const next = { ...current, [result.id]: result.record };
      for (const id of result.removedPhotoIds || []) delete next['photo:' + id];
      return next;
    });
  }

  async function deleteTodo(todoId: TodoId) {
    const { key, record } = await journalRequest<{
      key: string;
      record: unknown;
    }>('todos', { id: todoId }, 'DELETE');
    applyRecord({ id: key, record });
  }

  const items = getTodoItems(data);
  const count = items.filter((item) => data['todo:' + item.id]?.done).length;
  return {
    user,
    name,
    setName,
    ready,
    data,
    tab,
    mapStarted,
    err,
    busy,
    filter,
    setFilter,
    selectedTodo,
    selectTodo,
    addingTodo,
    revealTodo,
    todoSearch,
    setTodoSearch,
    activityTarget,
    items,
    count,
    load,
    goTo,
    openNotification,
    openNavigation,
    completeLogin,
    signOut,
    saveTodoOrder,
    applyCalendarChange,
    clearError: () => setError(''),
    openAddTodo: () => setAddingTodo(true),
    closeAddTodo: () => setAddingTodo(false),
    applyRecord,
    applyNewTodo,
    applyTodoCompletion,
    undoTodo,
    deleteTodo,
  };
}
