import { SectionCard } from "@/components/section-card";
import type { FieldView, FileView, ProfileView as View, ValueView } from "@/domain/profile/view";

/**
 * The selected profile, read-only (F58): each section as a card, each file with its fields as
 * labelled values and its body as plain text. Nothing here changes a file.
 */
export function ProfileView({ view }: { view: View }) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight break-words">{view.name}</h1>
      {view.sections.map((section) => (
        <SectionCard key={section.title} title={section.title}>
          {section.files.length === 0 ? (
            <p className="text-sm text-muted-foreground">No files.</p>
          ) : (
            <div className="divide-y">
              {section.files.map((file) => (
                <ProfileFile key={file.path} file={file} />
              ))}
            </div>
          )}
        </SectionCard>
      ))}
    </div>
  );
}

function ProfileFile({ file }: { file: FileView }) {
  return (
    <article className="space-y-3 py-4 first:pt-0 last:pb-0">
      <header>
        {file.name && <h3 className="font-medium break-words">{file.name}</h3>}
        <p className="font-mono text-xs break-all text-muted-foreground">{file.path}</p>
      </header>
      {file.fields.length > 0 && <Fields fields={file.fields} />}
      {file.text && <p className="text-sm break-words whitespace-pre-wrap">{file.text}</p>}
    </article>
  );
}

function Fields({ fields }: { fields: FieldView[] }) {
  return (
    <dl className="space-y-1 text-sm">
      {fields.map((field, index) => (
        <div key={index} className={field.value.kind === "text" || field.value.kind === "link" ? "flex flex-wrap gap-x-2" : "space-y-1"}>
          <dt className="text-muted-foreground">{field.label}</dt>
          <dd className={field.value.kind === "text" || field.value.kind === "link" ? "min-w-0 break-words" : "pl-4"}>
            <Value value={field.value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Value({ value }: { value: ValueView }) {
  switch (value.kind) {
    case "text":
      return <>{value.text}</>;
    case "link":
      return (
        <a href={value.href} target="_blank" rel="noreferrer" className="break-all text-primary underline underline-offset-2">
          {value.href}
        </a>
      );
    case "group":
      return <Fields fields={value.fields} />;
    case "list":
      return (
        <ul className="list-disc space-y-1 pl-4">
          {value.items.map((item, index) => (
            <li key={index}>
              <Value value={item} />
            </li>
          ))}
        </ul>
      );
  }
}
