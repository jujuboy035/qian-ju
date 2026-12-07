'use client';
import PasskeySettings, { PasskeyLogin } from '@/components/passkey-settings';
import { LogOut } from 'lucide-react';
import Weather from '@/components/weather';
import MemorySummary from '@/components/memory-summary';
import BottomNavigation from '@/components/bottom-navigation';
import PlaceMap from '@/components/place-map';
import Notifications from '@/components/notifications';
import CharacterAvatar from '@/components/character-avatar';
import TodoGrid from '@/components/todo-grid';
import ActivityCategories from '@/components/activity-categories';
import TodoCompletionDialog from '@/components/todo-completion-dialog';
import AddTodoDialog from '@/components/add-todo-dialog';
import LoveCheckin from '@/components/love-checkin';
import SharedQuestions from '@/components/shared-questions';
import OutingHistory from '@/components/outing-history';
import PlanCalendar from '@/components/plan-calendar';
import PushSettings from '@/components/push-settings';
import Poke from '@/components/poke';
import PrivateLetters from '@/components/private-letters';
import { useJournalPage } from '@/controllers/client/use-journal-page';

function Friends() {
  return (
    <img
      src="/images/couple.svg"
      className="friends couple-portrait"
      alt="小熊和小兔插画"
      width={320}
      height={190}
      fetchPriority="high"
    />
  );
}

/** 将首页和各功能页面接到同一个客户端控制器。 */
export default function JournalPage() {
  const {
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
    clearError,
    openAddTodo,
    closeAddTodo,
    saveTodoOrder,
    applyCalendarChange,
    applyRecord,
    applyNewTodo,
    applyTodoCompletion,
    undoTodo,
    deleteTodo,
  } = useJournalPage();
  return (
    <main>
      <div className="paper">
        <header>
          <button type="button" onClick={() => goTo('home')} className="brand">
            朝夕小记<span>我们的日常</span>
          </button>
          <span className="header-right">
            <span className="tiny">AccountA · AccountB</span>
            {user && (
              <Notifications
                key={user}
                onNavigate={(v, target) => openNotification(v, target)}
              />
            )}
          </span>
        </header>
        {!ready ? (
          <div className="loading">正在打开手账…</div>
        ) : !user ? (
          <section className="login">
            <span className="eyebrow">计划、照片，还有想说的话。</span>
            <h1>下次，一起去哪儿？</h1>
            <p>
              想去的地方，今天的小事。
              <br />
              都可以，慢慢记在这里。
            </p>
            <Friends />
            <div className="login-card">
              <h2>你好，欢迎回来。</h2>
              <p>选择你的账号</p>
              <div className="accounts" role="group" aria-label="选择登录账号">
                {['AccountA', 'AccountB'].map((n) => (
                  <button
                    type="button"
                    key={n}
                    className={name === n ? 'selected' : ''}
                    aria-pressed={name === n}
                    onClick={() => setName(n)}
                  >
                    <span>
                      <CharacterAvatar name={n} />
                    </span>
                    {n}
                  </button>
                ))}
              </div>
              <PasskeyLogin
                key={name}
                name={name}
                setup
                onLogin={completeLogin}
              />
            </div>
            <footer>每天，留下一点小美好。</footer>
          </section>
        ) : (
          <>
            <div className="welcome">
              <span>
                {user}，你好 <Weather detail />
              </span>
              <button
                className="logout-icon"
                aria-label="退出登录"
                title="退出登录"
                onClick={signOut}
              >
                <LogOut size={18} aria-hidden="true" />
              </button>
            </div>
            {tab === 'home' && (
              <>
                <section className="hero">
                  <span className="eyebrow">属于我们的手账</span>
                  <h1>
                    下一次的出行，
                    <br />
                    平凡日子里的闲聊。
                  </h1>
                  <p>一起，把小日子过得有趣一点。</p>
                </section>
                <PlanCalendar data={data} onSaved={applyCalendarChange} />
                <button
                  className="home-memory-link letter-link"
                  onClick={() => goTo('letters')}
                >
                  <span>✉</span>
                  <div>
                    <b>私密信箱</b>
                    <small>写一封留给未来的信 →</small>
                  </div>
                </button>
              </>
            )}
            {tab === 'memories' && (
              <section className="memories-page" aria-label="回忆">
                <MemorySummary
                  data={data}
                  onOpen={() =>
                    document
                      .getElementById('outing-history-title')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }
                  onRefresh={load}
                />
                <OutingHistory data={data} onSaved={applyCalendarChange} />
              </section>
            )}
            {tab === 'home' && (
              <>
                <details className="home-settings">
                  <summary>通行密钥</summary>
                  <PasskeySettings key={user} user={user} />
                </details>
                <details className="home-settings">
                  <summary>通知设置</summary>
                  <PushSettings key={user} user={user} />
                </details>
                <p className="weather-credit">
                  天气数据：
                  <a
                    href="https://open-meteo.com/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open-Meteo
                  </a>
                </p>
                <p className="end-note">下次再一起出发，也在这里相见。</p>
              </>
            )}
            {tab === 'letters' && (
              <>
                <button className="memory-back" onClick={() => goTo('home')}>
                  ← 返回首页
                </button>
                <PrivateLetters user={user} />
              </>
            )}
            {tab === 'love' && (
              <LoveCheckin user={user} data={data} onSaved={applyRecord} />
            )}
            {tab === 'questions' && <SharedQuestions />}
            {mapStarted && (
              <div hidden={tab !== 'map'}>
                <PlaceMap calendarData={data} active={tab === 'map'} />
              </div>
            )}
            {tab === 'list' && (
              <section className="page-section">
                <span className="eyebrow">一起做的小事</span>
                <h1 className="todo-page-title">一起做事</h1>
                <p>想一起做的事，一件一件慢慢实现。</p>
                <ActivityCategories user={user} target={activityTarget}>
                  <div className="milestone-card">
                    <span className="milestone-icon" aria-hidden="true">
                      ⚑
                    </span>
                    <div>
                      <span className="eyebrow">我们的里程碑</span>
                      <p>一起完成的小事</p>
                      <b>
                        {count}
                        <small> 件已完成！</small>
                      </b>
                      <p className="milestone-note">
                        让美好的回忆，一点点积累。
                      </p>
                    </div>
                  </div>
                  <button
                    className="primary add-todo-button"
                    onClick={openAddTodo}
                  >
                    ＋ 添加想做的事
                  </button>
                  <label className="todo-search">
                    搜索想做的事
                    <div>
                      <input
                        type="search"
                        placeholder="输入关键词，找找想一起做的事"
                        value={todoSearch}
                        onChange={(e) => setTodoSearch(e.target.value)}
                      />
                      {todoSearch && (
                        <button
                          type="button"
                          onClick={() => setTodoSearch('')}
                          aria-label="清空搜索"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </label>
                  <div className="filters">
                    {[
                      ['yet', `未完成 (${items.length - count})`],
                      ['done', `已完成 (${count})`],
                    ].map(([v, s]) => (
                      <button
                        className={filter === v ? 'active' : ''}
                        key={v}
                        onClick={() => setFilter(v)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                  <TodoGrid
                    key={filter + ':' + todoSearch}
                    query={todoSearch}
                    focusId={revealTodo}
                    items={items}
                    data={data}
                    busy={busy}
                    filter={filter}
                    onToggle={selectTodo}
                    onReorder={saveTodoOrder}
                  />
                </ActivityCategories>
              </section>
            )}
            {err && (
              <p role="alert" className="error toast" onClick={clearError}>
                {err}
              </p>
            )}
            <Poke key={user} user={user} />
            <BottomNavigation
              tab={tab}
              onNavigate={(value) => openNavigation(value)}
            />
          </>
        )}
        {addingTodo && (
          <AddTodoDialog onClose={closeAddTodo} onAdded={applyNewTodo} />
        )}
        {selectedTodo !== null && (
          <TodoCompletionDialog
            key={selectedTodo}
            id={selectedTodo}
            title={
              items.find((item) => item.id === selectedTodo)?.title ||
              '美好时光的记录'
            }
            record={data['todo:' + selectedTodo]}
            onClose={() => selectTodo(null)}
            onSaved={applyTodoCompletion}
            onUndo={() => undoTodo(selectedTodo)}
            onDelete={() => deleteTodo(selectedTodo)}
          />
        )}
      </div>
    </main>
  );
}
