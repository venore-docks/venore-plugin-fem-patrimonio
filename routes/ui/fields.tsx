import { cn } from "@venore/plugin-sdk/ui";

// Campos de formulário comuns. Sem estado: servem a componentes de servidor e de navegador.

/** Mesma altura e canto do `Input` do core, para o `<select>` nativo alinhar com os campos ao lado. */
export const FIELD_CLASS =
  "flex h-8 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-base text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:text-sm";

export function Field({ label, hint, optional = false, className, children }: { label: string; hint?: string; optional?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block space-y-1.5 text-sm", className)}>
      <span className="font-medium text-foreground">
        {label}
        {optional && <span className="font-normal text-muted-foreground"> (opcional)</span>}
      </span>
      {children}
      {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Escolha única em forma de pastilhas (rádios nativos: funcionam com teclado e leitor de tela). */
export function ChoiceGroup({ legend, name, options, defaultValue, required = false }: { legend: string; name: string; options: { value: string; label: string }[]; defaultValue?: string; required?: boolean }) {
  return (
    <fieldset className="space-y-1.5 text-sm">
      <legend className="font-medium text-foreground">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="inline-flex cursor-pointer items-center rounded-full border px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted has-[:checked]:border-foreground/40 has-[:checked]:bg-muted has-[:checked]:font-medium has-[:checked]:text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
          >
            <input type="radio" name={name} value={option.value} defaultChecked={option.value === defaultValue} required={required} className="sr-only" />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
