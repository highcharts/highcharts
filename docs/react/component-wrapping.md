---
description: >-
  Wrap supported Highcharts React components in your own components to
  organize chart structure and derive series data, using any React feature
  inside them.
---

# Component wrapping

You can wrap components supported by Highcharts React in your own components to better organize your code. Since v6.0.0, wrapped components are regular React components, so all React features, including hooks, context, memoization and Suspense boundaries, are supported, and components can be wrapped at any depth:

```tsx
import { useState } from "react";
import { Chart, Title, Tooltip, XAxis } from "@highcharts/react";
import { LineSeries } from "@highcharts/react/series/Line";
import { ColumnSeries } from "@highcharts/react/series/Column";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];

interface ProfitSeriesProps {
  revenue: number[];
  costs: number[];
}

function ProfitSeries({ revenue, costs }: ProfitSeriesProps) {
  const profit = revenue.map((value, index) => value - costs[index]);
  return <LineSeries data={profit} name="Profit" />;
}

function FinancialTooltip() {
  return (
    <Tooltip shared>
      <div data-hc-option="headerFormat">
        <b>{"{point.key}"}</b>
      </div>
      <div data-hc-option="pointFormat">
        {"{series.name}: "}
        <b>{"${point.y}"}</b>
      </div>
    </Tooltip>
  );
}

export default function FinancialChart() {
  const [data] = useState({
    revenue: [10000, 12000, 11000, 13000, 12000, 14000],
    costs: [7000, 8000, 8000, 9000, 8000, 9000],
  });

  return (
    <Chart>
      <Title>Financials</Title>
      <FinancialTooltip />
      <XAxis categories={MONTHS} />
      <ColumnSeries data={data.revenue} name="Revenue" />
      <ColumnSeries data={data.costs} name="Costs" />
      <ProfitSeries revenue={data.revenue} costs={data.costs} />
    </Chart>
  );
}
```

## Examples

The examples below show a few common patterns. They are not a complete list, as any other React feature works in wrapped components the same way.

### Hooks

A series component can manage its own state and effects, for example to add live data:

```tsx
import { useEffect, useState } from "react";
import { Chart, Title } from "@highcharts/react";
import { LineSeries } from "@highcharts/react/series/Line";

function LiveSeries() {
  const [data, setData] = useState([5, 3, 4, 7, 2]);

  useEffect(() => {
    const interval = setInterval(
      () => setData((prev) => [...prev, Math.round(Math.random() * 10)]),
      1000,
    );
    return () => clearInterval(interval);
  }, []);

  return <LineSeries data={data} name="Live data" />;
}

export default function LiveChart() {
  return (
    <Chart>
      <Title>Live data</Title>
      <LiveSeries />
    </Chart>
  );
}
```

### Context

Option and series components can read the same context, for example an app-wide unit setting:

```tsx
import { createContext, useContext, useState } from "react";
import { Chart, Tooltip, XAxis, YAxis } from "@highcharts/react";
import { LineSeries } from "@highcharts/react/series/Line";

type Unit = "C" | "F";

const UnitContext = createContext<Unit>("C");

function TemperatureOptions() {
  const unit = useContext(UnitContext);
  return (
    <>
      <YAxis>{`Temperature (°${unit})`}</YAxis>
      <Tooltip valueSuffix={` °${unit}`} />
    </>
  );
}

interface TemperatureSeriesProps {
  name: string;
  celsius: number[];
}

function TemperatureSeries({ name, celsius }: TemperatureSeriesProps) {
  const unit = useContext(UnitContext);
  const data =
    unit === "C" ? celsius : celsius.map((value) => (value * 9) / 5 + 32);
  return <LineSeries data={data} name={name} />;
}

export default function TemperatureChart() {
  const [unit, setUnit] = useState<Unit>("C");

  return (
    <UnitContext.Provider value={unit}>
      <button onClick={() => setUnit(unit === "C" ? "F" : "C")}>
        Switch unit
      </button>
      <Chart>
        <XAxis categories={["Jan", "Feb", "Mar", "Apr", "May", "Jun"]} />
        <TemperatureOptions />
        <TemperatureSeries name="Oslo" celsius={[-4, -4, 0, 5, 11, 15]} />
      </Chart>
    </UnitContext.Provider>
  );
}
```

### Shared defaults

A component can return several option components, for example to share a chart style across your app:

```tsx
import {
  Chart,
  Credits,
  Legend,
  Palette,
  Title,
  Tooltip,
} from "@highcharts/react";
import { ColumnSeries } from "@highcharts/react/series/Column";

function BrandStyle() {
  return (
    <>
      <Palette colors={["#6c3ec1", "#f2a900"]} />
      <Legend align="right" verticalAlign="top" />
      <Tooltip shared />
      <Credits enabled={false} />
    </>
  );
}

export default function SalesChart() {
  return (
    <Chart>
      <BrandStyle />
      <Title>Sales</Title>
      <ColumnSeries data={[5, 7, 6, 8, 7, 9]} name="Actual" />
      <ColumnSeries data={[6, 6, 7, 7, 8, 8]} name="Forecast" />
    </Chart>
  );
}
```

### Suspense

A series component can read its data with [`use`](https://react.dev/reference/react/use), while Suspense and error boundaries around the chart show the loading and error states:

```tsx
import { Suspense, use } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { Chart, Title, XAxis } from "@highcharts/react";
import { LineSeries } from "@highcharts/react/series/Line";

const ratesPromise = fetch(
  "https://www.highcharts.com/samples/data/usdeur.json",
).then((res) => res.json());

function RatesSeries() {
  const data = use(ratesPromise);
  return <LineSeries data={data} name="USD to EUR" />;
}

export default function ExchangeRateChart() {
  return (
    <ErrorBoundary fallback={<div>Could not load the exchange rates.</div>}>
      <Suspense fallback={<div>Loading the exchange rates...</div>}>
        <Chart>
          <Title>USD to EUR exchange rate</Title>
          <XAxis type="datetime" />
          <RatesSeries />
        </Chart>
      </Suspense>
    </ErrorBoundary>
  );
}
```

**Note:** The chart's children are rendered in a hidden element, so fallbacks of boundaries inside a chart are not displayed. Place the boundaries around the chart to show loading and error states.

**Note:** Option, module and series components are not applied when nested inside each other, e.g. `<Title />` inside `<Legend />`, except series inside [`<Drilldown />`](https://www.highcharts.com/docs/react/components/modules/drilldown). Set nested options through props instead.
