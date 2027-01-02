import { supabase } from "./lib/supabase.js";

function App() {
  return (
    <main className="page-shell">
      <section className="welcome-card" aria-labelledby="welcome-title">
        <p className="eyebrow">Your project is ready</p>
        <h1 id="welcome-title">{{PROJECT_NAME}}</h1>
        <p className="description">{{PROJECT_DESCRIPTION_JSX}}</p>
        <div className="setup-status" role="status">
          <span className={`status-dot${supabase ? " is-ready" : ""}`} />
          {supabase
            ? "Supabase is configured."
            : "Add your Supabase URL and publishable key to .env.local to connect."}
        </div>
        <h2>Planned features</h2>
        <ul className="feature-list">
          {{FEATURES_JSX}}
        </ul>
        <p className="hint">
          Review <code>docs/PROJECT_SPEC.md</code> and{" "}
          <code>docs/TASKS.md</code> to continue with GitHub Copilot Agent.
        </p>
      </section>
    </main>
  );
}

export default App;
