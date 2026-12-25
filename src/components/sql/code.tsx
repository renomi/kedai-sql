import { Scroller } from '@/components/ui/scroller'
import { cn } from '@/lib/cn'
import { type Coloured, highlightSql } from '@engine/highlight'
import type { Code } from '@generated'

const Tokens = ({ tokens }: { tokens: Coloured[] }) =>
  tokens.map((token, i) =>
    typeof token === 'string' ? (
      token
    ) : (
      <span key={i} className={`tok-${token[0]}`}>
        {token[1]}
      </span>
    ),
  )

/** Extracts plain text from highlighted code for copying. */
export const sourceOf = (code: Code): string =>
  code.lang === 'sql'
    ? code.sql
    : code.lines.map((line) => line.map((token) => (typeof token === 'string' ? token : token[1])).join('')).join('\n')

/** Syntax-highlighted SQL tokens; must be rendered inside a `<pre>`. */
export const Sql = ({ children }: { children: string }) => <Tokens tokens={highlightSql(children)} />

/** Read-only syntax-highlighted code block. `label` provides the accessible name for screen readers. */
export const CodeBlock = ({ code, label, className }: { code: Code; label: string; className?: string }) => (
  <Scroller label={label} className={cn('code fade-edges', className)}>
    <pre>
      <code>
        {code.lang === 'sql' ? (
          <Sql>{code.sql}</Sql>
        ) : (
          code.lines.map((line, i) => (
            <span key={i}>
              <Tokens tokens={line} />
              {'\n'}
            </span>
          ))
        )}
      </code>
    </pre>
  </Scroller>
)

export const SqlBlock = ({ sql, ...props }: { sql: string; label: string; className?: string }) => (
  <CodeBlock code={{ lang: 'sql', sql }} {...props} />
)
