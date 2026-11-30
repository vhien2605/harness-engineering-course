interface WelcomePanelProps {
  documentCount: number;
}

export function WelcomePanel({ documentCount }: WelcomePanelProps) {
  return (
    <section className="card welcome-panel">
      <h2>Welcome to your Knowledge Base</h2>
      <p className="muted">
        A local, offline workspace for reading your documents and asking questions about them.
      </p>

      <ol className="welcome-steps">
        <li>
          <strong>Import</strong> a <code>.txt</code> or <code>.md</code> file from the sidebar.
        </li>
        <li>
          <strong>Index</strong> the document to split it into searchable chunks.
        </li>
        <li>
          <strong>Ask</strong> a question below; answers cite the matching passages.
        </li>
      </ol>

      <p className="muted">
        {documentCount === 0
          ? 'Your library is empty. Import your first document to begin.'
          : `${documentCount} document${documentCount === 1 ? '' : 's'} in your library. Select one from the sidebar to read it.`}
      </p>
    </section>
  );
}
