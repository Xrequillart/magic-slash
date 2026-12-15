import { describe, expect, it } from 'vitest'
import { reviewBodyToMarkdown } from './reviewBodyMarkdown'

const FIX_BADGE =
  '<a href="https://app.greptile.com/ide/claude-code?prompt=This%20is%20a%20comment"><picture><source media="(prefers-color-scheme: dark)" srcset="https://example.com/FixInClaudeDark.svg"><source media="(prefers-color-scheme: light)" srcset="https://example.com/FixInClaude.svg"><img alt="Fix in Claude Code" src="https://example.com/FixInClaude.svg"></picture></a>'

describe('reviewBodyToMarkdown', () => {
  it('leaves a body without markup untouched', () => {
    expect(reviewBodyToMarkdown('**Bold** and `code`')).toBe('**Bold** and `code`')
  })

  it('turns a Greptile note into its words, the severity as a tag and the tool badge gone', () => {
    const body = `<a href=""><img alt="P1" src="https://example.com/p1.svg" align="top"></a> **Open threads can be missed**\n\nThe count reads only the first page.\n\n${FIX_BADGE}`
    expect(reviewBodyToMarkdown(body)).toBe('`P1` **Open threads can be missed**\n\nThe count reads only the first page.')
  })

  it('drops comments, bots metadata included', () => {
    expect(reviewBodyToMarkdown('Looks good <!-- greptile-auto-approve {"id":"1"} -->')).toBe('Looks good')
  })

  it('keeps links, details and emphasis as markdown', () => {
    const body = '<details><summary>Why</summary>See <a href="https://example.com/doc">the doc</a>, <b>now</b>.<br>Thanks</details>'
    expect(reviewBodyToMarkdown(body)).toBe('**Why**\nSee [the doc](https://example.com/doc), **now**.  \nThanks')
  })

  it('never touches code, fenced or inline', () => {
    const body = 'Use `<div>` here.\n\n```html\n<div class="x">&amp;</div>\n```\n<p>Done</p>'
    expect(reviewBodyToMarkdown(body)).toBe('Use `<div>` here.\n\n```html\n<div class="x">&amp;</div>\n```\nDone')
  })

  it('decodes entities in prose', () => {
    expect(reviewBodyToMarkdown('a &lt; b &amp;&amp; c')).toBe('a < b && c')
  })
})
