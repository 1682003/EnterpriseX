"use client";

import { useState, type FormEvent } from "react";
import { AppIcon } from "@/components/ui/app-icon";

const suggestions = [
  "Summarize pending purchase approvals",
  "Explain today's finance activity",
  "Identify inventory items needing attention"
];

export function AIAssistantPanel() {
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!prompt.trim()) return;

    setResponse(
      "The AI assistant interface is ready. Model connectivity, business-data retrieval, authorization and audit logging will be implemented in the later AI assessments. This is currently a UI demonstration, not a connected AI model."
    );
  }

  return (
    <section className="rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-5">
      <div className="flex items-center gap-2">
        <div className="rounded-lg bg-indigo-600 p-2 text-white">
          <AppIcon name="Sparkles" size={18} />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Enterprise AI Assistant</h2>
          <p className="text-[11px] text-slate-500">AI-assisted business workspace</p>
        </div>
        <span className="ml-auto rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[9px] font-semibold text-amber-700">
          UI DEMO
        </span>
      </div>

      <p className="mt-4 text-xs leading-5 text-slate-600">
        Explore business questions and discover relevant ERP workflows.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {suggestions.map(suggestion => (
          <button
            key={suggestion}
            onClick={() => setPrompt(suggestion)}
            className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-[10px] text-slate-600 hover:border-indigo-300"
          >
            {suggestion}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex gap-2">
        <input
          value={prompt}
          onChange={event => setPrompt(event.target.value)}
          placeholder="Ask about your business..."
          className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs outline-none focus:border-indigo-400"
          aria-label="Ask the AI assistant"
        />
        <button
          type="submit"
          className="flex items-center justify-center rounded-lg bg-indigo-600 px-3 text-white hover:bg-indigo-700"
          aria-label="Submit question"
        >
          <AppIcon name="Send" size={16} />
        </button>
      </form>

      {response && (
        <div className="mt-3 rounded-lg border border-indigo-100 bg-white p-3 text-xs leading-5 text-slate-600">
          {response}
        </div>
      )}
    </section>
  );
}
