/**
 * Winner Flex toolbar icons cropped from the clear navigation strip into
 * `public/wf-icons/toolbar/*.png`. Map CadShell tool ids → PNG URLs.
 * SVG glyphs remain the fallback when no crop exists.
 */

/** toolId (DrawingToolbar / WinnerNavToolbar `t.id`) → public path under /wf-icons/ */
export const WF_TOOL_ICON: Record<string, string> = {
  back: "/wf-icons/toolbar/00-back.png",
  "view-plan": "/wf-icons/toolbar/01-view-plan.png",
  "view-elev-front": "/wf-icons/toolbar/02-view-elev.png",
  "view-elev-side": "/wf-icons/toolbar/03-view-corner-l.png",
  "view-perspective": "/wf-icons/toolbar/04-view-corner-r.png",
  save: "/wf-icons/toolbar/05-save.png",
  print: "/wf-icons/toolbar/06-print.png",
  "render-360": "/wf-icons/toolbar/07-render-360.png",
  undo: "/wf-icons/toolbar/08-undo.png",
  redo: "/wf-icons/toolbar/09-redo.png",
  cut: "/wf-icons/toolbar/10-cut.png",
  copy: "/wf-icons/toolbar/11-copy.png",
  paste: "/wf-icons/toolbar/12-paste.png",
  "zoom-in": "/wf-icons/toolbar/13-zoom-in.png",
  "zoom-out": "/wf-icons/toolbar/14-zoom-out.png",
  "zoom-selection": "/wf-icons/toolbar/15-zoom-selection.png",
  "zoom-fit": "/wf-icons/toolbar/16-zoom-fit.png",
  "zoom-prev": "/wf-icons/toolbar/17-zoom-prev.png",
  doc: "/wf-icons/toolbar/18-doc.png",
  comment: "/wf-icons/toolbar/19-comment.png",
  text: "/wf-icons/toolbar/20-text.png",
  palette: "/wf-icons/toolbar/21-palette.png",
  rotate: "/wf-icons/toolbar/22-rotate.png",
  "nudge-calc": "/wf-icons/toolbar/23-calculator.png",
  select: "/wf-icons/toolbar/24-select.png",
  "snap-ext": "/wf-icons/toolbar/25-snap-ext.png",
  "snap-int": "/wf-icons/toolbar/26-snap-int.png",
  "snap-parallel": "/wf-icons/toolbar/27-snap-parallel.png",
  "plan-grid": "/wf-icons/toolbar/28-grid.png",
  grid: "/wf-icons/toolbar/28-grid.png",
  dims: "/wf-icons/toolbar/29-dims.png",
  align: "/wf-icons/toolbar/30-align.png",
  measure: "/wf-icons/toolbar/31-measure-tape.png",
};

export function wfIconSrc(toolId: string): string | undefined {
  return WF_TOOL_ICON[toolId];
}
