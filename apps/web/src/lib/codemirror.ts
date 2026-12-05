// CodeMirror for the lab file editor. Imported dynamically, so the exercise
// page loads without it. Colors are the semantic tokens, so the editor follows
// light and dark (data-theme) without a second theme.
import { EditorState, type Extension } from '@codemirror/state';
import {
	EditorView,
	drawSelection,
	highlightActiveLine,
	highlightActiveLineGutter,
	highlightSpecialChars,
	keymap,
	lineNumbers
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
	HighlightStyle,
	StreamLanguage,
	bracketMatching,
	indentOnInput,
	indentUnit,
	syntaxHighlighting
} from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { yaml } from '@codemirror/lang-yaml';
import { json } from '@codemirror/lang-json';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';

export function language(path: string): Extension {
	const name = path.split('/').pop()?.toLowerCase() ?? '';
	if (/\.ya?ml$/.test(name)) return yaml();
	if (/\.json$/.test(name)) return json();
	if (/^(docker|container)file/.test(name) || name.endsWith('.dockerfile'))
		return StreamLanguage.define(dockerFile);
	if (/\.(sh|bash)$/.test(name) || /^\.(bashrc|profile|bash_profile)$/.test(name))
		return StreamLanguage.define(shell);
	return [];
}

const v = (n: string) => `var(--color-${n})`;

const theme = EditorView.theme({
	'&': { height: '100%', color: v('fg'), backgroundColor: v('surface'), fontSize: '13px' },
	'.cm-scroller': { fontFamily: 'var(--font-mono)', lineHeight: '1.6' },
	'.cm-content': { caretColor: v('accent-600') },
	'.cm-cursor': { borderLeftColor: v('accent-600'), borderLeftWidth: '2px' },
	'&.cm-focused': { outline: 'none' },
	'.cm-gutters': { backgroundColor: v('surface'), color: v('muted'), border: 'none' },
	'.cm-activeLine': {
		backgroundColor: 'color-mix(in srgb, var(--color-subtle) 60%, transparent)'
	},
	'.cm-activeLineGutter': { backgroundColor: 'transparent', color: v('fg') },
	'&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
		backgroundColor: `${v('accent-100')} !important`
	},
	'.cm-matchingBracket': {
		backgroundColor: v('accent-100'),
		outline: `1px solid ${v('accent-200')}`
	}
});

const highlight = HighlightStyle.define([
	{ tag: [t.keyword, t.definitionKeyword, t.operatorKeyword], color: v('accent-700') },
	{ tag: [t.propertyName, t.definition(t.propertyName)], color: v('accent-600') },
	{ tag: [t.string, t.special(t.string)], color: v('success-600') },
	{ tag: [t.number, t.bool, t.null, t.atom], color: v('warning-700') },
	{ tag: [t.comment, t.meta], color: v('muted'), fontStyle: 'italic' },
	{ tag: [t.variableName, t.labelName], color: v('danger-700') },
	{ tag: [t.typeName, t.tagName], color: v('accent-700') },
	{ tag: t.invalid, color: v('danger-600') }
]);

export type Editor = {
	view: EditorView;
	text: () => string;
	set: (text: string) => void;
	destroy: () => void;
};

/** label names the editor for screen readers. onsave runs on Cmd/Ctrl+S. */
export function createEditor(
	parent: HTMLElement,
	opts: { doc: string; path: string; label: string; onchange: () => void; onsave: () => void }
): Editor {
	const view = new EditorView({
		parent,
		state: EditorState.create({
			doc: opts.doc,
			extensions: [
				lineNumbers(),
				highlightActiveLineGutter(),
				highlightSpecialChars(),
				history(),
				drawSelection(),
				indentOnInput(),
				bracketMatching(),
				highlightActiveLine(),
				// YAML wants spaces: Tab inserts two. Escape then Tab leaves the editor.
				indentUnit.of('  '),
				EditorState.tabSize.of(2),
				keymap.of([
					{ key: 'Mod-s', preventDefault: true, run: () => (opts.onsave(), true) },
					...defaultKeymap,
					...historyKeymap,
					indentWithTab
				]),
				syntaxHighlighting(highlight),
				theme,
				language(opts.path),
				EditorView.contentAttributes.of({ 'aria-label': opts.label }),
				EditorView.updateListener.of((u) => u.docChanged && opts.onchange())
			]
		})
	});
	return {
		view,
		text: () => view.state.doc.toString(),
		set: (text) =>
			view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }),
		destroy: () => view.destroy()
	};
}
