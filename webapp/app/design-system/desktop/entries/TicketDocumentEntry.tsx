'use client'

import { CommentCard, Text, TicketDocument } from '@ds/desktop'
import type { DesktopTheme } from '@/lib/desktopTheme'
import { EntryHeader, EntrySection, PropsTable, Snippet, Specimen, Stage, type PropRow } from '../parts'
import { usesOf } from './ids'

const PROPS: PropRow[] = [
  { name: 'tracker', type: "'jira' | 'github'", required: true, description: 'Which mark and which tone the id wears.' },
  { name: 'ticketId', type: 'string', required: true, description: 'PER-1234 or #234, printed exactly as given.' },
  { name: 'title', type: 'string', required: true, description: 'The h1.' },
  { name: 'byline', type: 'string', required: true, description: 'Who opened it, when, and how much was said since. Already translated.' },
  { name: 'headingRef', type: 'Ref<HTMLDivElement>', description: 'The heading block, for a caller that watches it scroll away.' },
  { name: 'children', type: 'ReactNode', required: true, description: 'The description: rendered markdown, whose renderer is the app’s.' },
  { name: 'thread', type: 'ReactNode', description: 'The replies. Absent draws no second hairline either.' },
  { name: 'className', type: 'string', description: 'Margins and width.' },
]

export function TicketDocumentEntry({ theme, onOpen }: { theme: DesktopTheme; onOpen?: (id: string) => void }) {
  return (
    <article className="flex flex-col divide-y divide-hairline">
      <EntryHeader title="TicketDocument" uses={usesOf('ticketdocument')} onOpen={onOpen}>
        A ticket as a document: its id, its title, who opened it, what it says, then the conversation.
      </EntryHeader>

      <EntrySection
        title="The description has no card"
        note="It is the page, not an object on it. The replies keep their card because each of them is an object: somebody’s, with a date."
      >
        <Stage theme={theme}>
          <Specimen label="a ticket and one reply">
            <TicketDocument
              tracker="jira"
              ticketId="MS-131"
              title="The chat loses its draft when you change session"
              byline="Opened by Ada on 12 Dec 2026 · 1 comment"
              thread={
                <CommentCard
                  author="Grace"
                  verb="commented"
                  date="13 Dec 2026"
                  avatar={{ src: null, alt: '', fallback: 'initials', name: 'Grace' }}
                >
                  <Text size="sm">Reproduced.</Text>
                </CommentCard>
              }
            >
              <Text size="sm">The draft should stay with its session until it is sent.</Text>
            </TicketDocument>
          </Specimen>
        </Stage>
      </EntrySection>

      <EntrySection title="Props">
        <PropsTable rows={PROPS} />
        <Snippet>{`<TicketDocument tracker="jira" ticketId="MS-131" title={title} byline={byline} thread={replies}>
  <MarkdownView content={body} />
</TicketDocument>`}</Snippet>
      </EntrySection>
    </article>
  )
}
