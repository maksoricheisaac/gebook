"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@gebook/shared/ui/chart";
import type { SalesTimeseriesPoint } from "@gebook/shared/domain/api-types";

const chartConfig = {
  unitsSold: { label: "Exemplaires", color: "var(--chart-1)" },
} satisfies ChartConfig;

/**
 * Exemplaires vendus jour par jour — le graphe de l'écran « Performances ».
 *
 * En barres et non en aire, contrairement à l'encaissement : un exemplaire est
 * une unité entière et discontinue, et une courbe laisserait lire 2,5
 * exemplaires entre deux jours. L'axe vertical ne porte que des entiers pour
 * la même raison.
 */
export function SalesChart({ data }: { data: SalesTimeseriesPoint[] }) {
  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full">
      <BarChart data={data} margin={{ left: 8, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={32}
          tickFormatter={(value: string) =>
            new Date(value).toLocaleDateString("fr-FR", {
              day: "numeric",
              month: "short",
            })
          }
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={32}
          allowDecimals={false}
          tickMargin={4}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(value) =>
                new Date(String(value)).toLocaleDateString("fr-FR", {
                  day: "numeric",
                  month: "long",
                })
              }
              formatter={(value) => [
                String(value),
                Number(value) > 1 ? " exemplaires" : " exemplaire",
              ]}
            />
          }
        />
        <Bar
          dataKey="unitsSold"
          fill="var(--color-unitsSold)"
          radius={[3, 3, 0, 0]}
          maxBarSize={28}
        />
      </BarChart>
    </ChartContainer>
  );
}
