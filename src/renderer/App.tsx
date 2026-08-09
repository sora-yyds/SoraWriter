import { useEffect, useState } from 'react';

export function App() {
  const [appInfo, setAppInfo] = useState<{ name: string; version: string }>();

  useEffect(() => {
    void window.sora.getAppInfo().then(setAppInfo);
  }, []);

  return (
    <main className="app-shell">
      <section className="welcome-card" aria-labelledby="app-title">
        <p className="eyebrow">2.0 rewrite</p>
        <h1 id="app-title">SoraWriter</h1>
        <p className="subtitle">现代、开源、离线优先的 Markdown 写作体验。</p>
        <div className="mode-switch" role="group" aria-label="编辑模式">
          <button type="button" className="mode-button">Source</button>
          <button type="button" className="mode-button mode-button-active">Split</button>
          <button type="button" className="mode-button">Live</button>
        </div>
        <p className="status">工程骨架已就绪，下一步实现文档核心。</p>
        <small>{appInfo ? `${appInfo.name} ${appInfo.version}` : 'Loading…'}</small>
      </section>
    </main>
  );
}
