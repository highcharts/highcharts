---
description: >-
  Add form controls that edit the options of a chart, group them, and use
  standalone controls, built on the @highcharts/controls package, which must be
  installed separately.
---

# Controls

You can add form controls that edit your chart's options using the `Controls` component. It is built on the [@highcharts/controls](https://www.npmjs.com/package/@highcharts/controls) package, which must be installed separately:

```sh
npm install @highcharts/controls
```

Pass your chart's [`ref`](https://www.highcharts.com/docs/react/chart-instance) to the `target` prop of the `Controls` component, and add a `Control` component for each option:

```tsx
import { useRef } from "react";
import { Chart, type HighchartsReactRefObject } from "@highcharts/react";
import { LineSeries } from "@highcharts/react/series/Line";
import { Controls, Control } from "@highcharts/react/Controls";

export default function ControlsChart() {
  const chartRef = useRef<HighchartsReactRefObject>(null);

  return (
    <>
      <Chart ref={chartRef}>
        <LineSeries data={[1, 10, 100, 1000, 10000]} />
      </Chart>
      <Controls target={chartRef}>
        <Control path="yAxis.type" options={["linear", "logarithmic"]} />
      </Controls>
    </>
  );
}
```

### Props

| Prop        | Type      | Default          | Description                                        |
| ----------- | --------- | ---------------- | -------------------------------------------------- |
| target      | `ref`     | -                | Ref of the chart to edit.                          |
| display     | `string`  | `"inline-block"` | Set to `"block"` to take the full width.           |
| showPreview | `boolean` | `true`           | Adds a button that shows the chart's options.      |
| injectCSS   | `boolean` | `true`           | Loads the package stylesheet and its Google Fonts. |

**Note:** If your charts use a separate copy of Highcharts, passed with `setHighcharts` or the `highcharts` prop, render `Controls` after the chart. Otherwise, it is not connected to the chart.

## Control

Use `Control` to edit the chart option at its `path`.

### Props

| Prop           | Type                              | Default               | Description                                                                                                |
| -------------- | --------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------- |
| path           | `string`                          | -                     | Path of the option, such as `legend.align` or `series[0].color`.                                           |
| type           | `string`                          | Deduced               | Type of the control: `boolean`, `color`, `number`, `select` or `text`.                                     |
| label          | `string`                          | The path              | Label of the control, rendered as HTML, so do not pass untrusted input.                                    |
| value          | `boolean` \| `number` \| `string` | -                     | Initial value when the option has no default or chart value, or the current value of a standalone control. |
| options        | `Array<string>`                   | Deduced from the path | Values of a `select`.                                                                                      |
| min, max, step | `number`                          | Deduced from the path | Range and step of a `number`.                                                                              |
| nullable       | `boolean`                         | `false`               | Adds a button that sets the option to `null`.                                                              |
| onChange       | `function`                        | -                     | Called with the new value when the control is edited.                                                      |
| injectCSS      | `boolean`                         | `true`                | Loads the package stylesheet and its Google Fonts. Standalone controls only.                               |

**Note:** Options set in the chart's props take priority over the control. To edit such an option, update the props from `onChange`.

## Groups and separators

Use `ControlsGroup` to put controls under a header, and `ControlsSeparator` to draw a line between them:

```tsx
<Controls target={chartRef}>
  <ControlsGroup header="Legend" collapsible>
    <Control path="legend.enabled" />
    <ControlsSeparator />
    <Control path="legend.align" />
  </ControlsGroup>
</Controls>
```

### Props

| Prop        | Type        | Default | Description                             |
| ----------- | ----------- | ------- | --------------------------------------- |
| header      | `ReactNode` | -       | Header of the group.                    |
| description | `ReactNode` | -       | Text under the header.                  |
| collapsible | `boolean`   | `false` | Adds a button that collapses the group. |
| collapsed   | `boolean`   | `false` | Starts the group collapsed.             |
| className   | `string`    | -       | Class name of the group.                |

## Standalone controls

You can also use a `Control` outside `Controls`, where it is not connected to a chart. Set its value with `value`, and read changes with `onChange`:

```tsx
import { useState } from "react";
import { Control } from "@highcharts/react/Controls";

export default function ColorPicker() {
  const [color, setColor] = useState("#2caffe");

  return (
    <Control type="color" label="Color" value={color} onChange={setColor} />
  );
}
```
