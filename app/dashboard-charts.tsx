"use client";

/**
 * Gráficos do mês (cascata, Sankey e treemap) da visão geral.
 *
 * Tudo é desenhado com SVG/CSS próprios, sem dependência nova, a partir dos
 * mesmos totais que alimentam o saldo do mês: receitas (frequentes ativas +
 * movimentações de receita do mês) e despesas por categoria (movimentações,
 * contas recorrentes, faturas de cartão e compromissos em andamento).
 * Nenhum número é inventado: sem dados, cada painel mostra estado vazio.
 */

export type FlowSlice = {
  label: string;
  value: number;
  color: string;
};

type MonthFlowChartsProps = {
  monthLabel: string;
  incomeTotal: number;
  expenseTotal: number;
  incomeByCategory: FlowSlice[];
  expenseByCategory: FlowSlice[];
  ready: boolean;
  valuesHidden: boolean;
};

const money = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
});

const INCOME_PALETTE = ["#267b5a", "#3cc5ab", "#6c5ce7", "#c78462", "#4e6a9a", "#9b5270"];
const SURPLUS_COLOR = "#24906e";
const DEFICIT_COLOR = "#d95f4b";
const POOL_COLOR = "#5d4dd8";
const OTHER_COLOR = "#8a9691";

function compactMoney(value: number) {
  const sign = value < 0 ? "−" : "";
  const absolute = Math.abs(value);
  if (absolute >= 1000) {
    return `${sign}R$ ${(absolute / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  }
  return `${sign}R$ ${absolute.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`;
}

function percent(part: number, total: number) {
  if (total <= 0) return "0%";
  const value = (part / total) * 100;
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: value < 10 ? 1 : 0 })}%`;
}

/** Mantém as maiores fatias e agrupa o restante, sem perder nenhum real. */
function capSlices(slices: FlowSlice[], limit: number, otherLabel: string): FlowSlice[] {
  const positive = slices.filter((slice) => slice.value > 0).sort((a, b) => b.value - a.value);
  if (positive.length <= limit) return positive;
  const kept = positive.slice(0, limit);
  const rest = positive.slice(limit).reduce((sum, slice) => sum + slice.value, 0);
  return rest > 0 ? [...kept, { label: otherLabel, value: rest, color: OTHER_COLOR }] : kept;
}

function truncateLabel(label: string, maxLength: number) {
  return label.length > maxLength ? `${label.slice(0, maxLength - 1).trimEnd()}…` : label;
}

function isLightColor(hex: string) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) return false;
  const value = parseInt(match[1], 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return (red * 299 + green * 587 + blue * 114) / 1000 > 165;
}

function PanelHeading({ kicker, title, subtitle }: { kicker: string; title: string; subtitle: string }) {
  return (
    <div className="panel-header">
      <div>
        <p className="section-kicker">{kicker}</p>
        <h2>{title}</h2>
        <span className="panel-subtitle">{subtitle}</span>
      </div>
    </div>
  );
}

function EmptyState({ children }: { children: string }) {
  return (
    <div className="flow-empty">
      <strong>Nada para mostrar ainda</strong>
      <p>{children}</p>
    </div>
  );
}

/**
 * Skeleton enquanto os dados do mês carregam: ocupa a mesma altura do
 * gráfico final para a página não pular quando os números chegam.
 * O brilho é desligado pelo bloco global de prefers-reduced-motion.
 */
function ChartSkeleton({ variant, label }: { variant: "waterfall" | "sankey" | "treemap"; label: string }) {
  return (
    <div className={`flow-skeleton flow-skeleton-${variant}`} role="status" aria-busy="true" aria-label={`Carregando ${label}`}>
      {variant === "waterfall" && [72, 54, 63, 38, 47, 58].map((height, index) => (
        <span key={index} style={{ height: `${height}%` }} />
      ))}
      {variant === "sankey" && (
        <>
          <span className="flow-skeleton-node" />
          <span className="flow-skeleton-flow" />
          <span className="flow-skeleton-node" />
          <span className="flow-skeleton-flow" />
          <span className="flow-skeleton-node" />
        </>
      )}
      {variant === "treemap" && [42, 28, 18, 12].map((width, index) => (
        <span key={index} style={{ width: `${width}%` }} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cascata: receitas → categorias de despesa → sobra (ou falta)       */
/* ------------------------------------------------------------------ */

type WaterfallStep = {
  label: string;
  delta: number;
  from: number;
  to: number;
  color: string;
  kind: "income" | "expense" | "result";
};

function WaterfallChart({ incomeTotal, expenseByCategory, balance, valuesHidden }: {
  incomeTotal: number;
  expenseByCategory: FlowSlice[];
  balance: number;
  valuesHidden: boolean;
}) {
  const categories = capSlices(expenseByCategory, 5, "Outras categorias");
  const steps: WaterfallStep[] = [
    { label: "Receitas", delta: incomeTotal, from: 0, to: incomeTotal, color: POOL_COLOR, kind: "income" },
  ];
  let running = incomeTotal;
  categories.forEach((category) => {
    steps.push({
      label: category.label,
      delta: -category.value,
      from: running,
      to: running - category.value,
      color: category.color,
      kind: "expense",
    });
    running -= category.value;
  });
  steps.push({
    label: balance >= 0 ? "Sobra do mês" : "Faltou no mês",
    delta: balance,
    from: 0,
    to: balance,
    color: balance >= 0 ? SURPLUS_COLOR : DEFICIT_COLOR,
    kind: "result",
  });

  const domainMax = Math.max(incomeTotal, balance, 0);
  const domainMin = Math.min(balance, 0);
  const range = domainMax - domainMin || 1;
  const pct = (value: number) => ((value - domainMin) / range) * 100;
  const zeroPct = pct(0);

  return (
    <div
      className="waterfall"
      role="img"
      aria-label={valuesHidden
        ? "Gráfico em cascata do mês, com valores ocultos"
        : `Gráfico em cascata do mês: receitas de ${money.format(incomeTotal)}, despesas de ${money.format(incomeTotal - balance)} e ${balance >= 0 ? "sobra" : "falta"} de ${money.format(Math.abs(balance))}`}
    >
      <div className="waterfall-plot">
        <i className="waterfall-zero" style={{ bottom: `${zeroPct}%` }} aria-hidden="true" />
        {steps.slice(0, -1).map((step, index) => (
          <i
            key={`connector-${step.label}`}
            className="waterfall-connector"
            aria-hidden="true"
            style={{
              left: `${((index + 0.5) / steps.length) * 100}%`,
              width: `${100 / steps.length}%`,
              bottom: `${pct(step.to)}%`,
            }}
          />
        ))}
        {steps.map((step) => {
          const top = Math.max(step.from, step.to);
          const bottom = Math.min(step.from, step.to);
          const height = Math.max(pct(top) - pct(bottom), step.delta === 0 ? 0 : 1.2);
          const valueAbove = step.kind !== "expense" || pct(bottom) > 14;
          return (
            <div
              className="waterfall-column"
              key={`${step.kind}-${step.label}`}
              title={valuesHidden ? step.label : `${step.label}: ${money.format(step.delta)}`}
            >
              <span
                className="waterfall-bar"
                style={{ bottom: `${pct(bottom)}%`, height: `${height}%`, background: step.color }}
              />
              <span
                className={`waterfall-value flow-value ${valueAbove ? "above" : "below"}`}
                style={valueAbove
                  ? { bottom: `calc(${pct(top)}% + 4px)` }
                  : { bottom: `calc(${pct(bottom)}% - 16px)` }}
              >
                {compactMoney(step.delta).replace("R$ ", "")}
              </span>
            </div>
          );
        })}
      </div>
      <div className="waterfall-labels" aria-hidden="true">
        {steps.map((step) => (
          <span key={`label-${step.kind}-${step.label}`} className={step.kind === "result" ? "result" : ""}>
            <i style={{ background: step.color }} />
            {step.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sankey: fontes de receita → receitas do mês → gastos e sobra       */
/* ------------------------------------------------------------------ */

type SankeyNode = FlowSlice & { y: number; height: number };

function layoutSankeySide(slices: FlowSlice[], scale: number, top: number, gap: number): SankeyNode[] {
  let y = top;
  return slices.map((slice) => {
    const height = Math.max(4, slice.value * scale);
    const node = { ...slice, y, height };
    y += height + gap;
    return node;
  });
}

function sankeyPath(x1: number, y1Top: number, y1Bottom: number, x2: number, y2Top: number, y2Bottom: number) {
  const midX = (x1 + x2) / 2;
  return [
    `M ${x1} ${y1Top}`,
    `C ${midX} ${y1Top}, ${midX} ${y2Top}, ${x2} ${y2Top}`,
    `L ${x2} ${y2Bottom}`,
    `C ${midX} ${y2Bottom}, ${midX} ${y1Bottom}, ${x1} ${y1Bottom}`,
    "Z",
  ].join(" ");
}

function SankeyChart({ incomeTotal, expenseTotal, incomeByCategory, expenseByCategory, balance, valuesHidden }: {
  incomeTotal: number;
  expenseTotal: number;
  incomeByCategory: FlowSlice[];
  expenseByCategory: FlowSlice[];
  balance: number;
  valuesHidden: boolean;
}) {
  const sources = capSlices(incomeByCategory, 4, "Outras receitas")
    .map((slice, index) => ({ ...slice, color: INCOME_PALETTE[index % INCOME_PALETTE.length] }));
  if (balance < 0) {
    sources.push({ label: "Faltou no mês", value: -balance, color: DEFICIT_COLOR });
  }
  const destinations = capSlices(expenseByCategory, 6, "Outras categorias");
  if (balance > 0) {
    destinations.push({ label: "Sobra do mês", value: balance, color: SURPLUS_COLOR });
  }

  const totalFlow = Math.max(incomeTotal, expenseTotal);
  const width = 360;
  const top = 22;
  const gap = 10;
  const nodeWidth = 12;
  const leftX = 118;
  const poolX = (width - nodeWidth) / 2;
  const rightX = width - 118 - nodeWidth;

  const maxNodes = Math.max(sources.length, destinations.length, 1);
  const plotHeight = Math.max(190, maxNodes * 36);
  const scale = (plotHeight - gap * (maxNodes - 1)) / totalFlow;
  const leftNodes = layoutSankeySide(sources, scale, top, gap);
  const rightNodes = layoutSankeySide(destinations, scale, top, gap);
  const stackBottom = (nodes: SankeyNode[]) => nodes.reduce((max, node) => Math.max(max, node.y + node.height), top);
  const height = Math.max(stackBottom(leftNodes), stackBottom(rightNodes)) + 8;
  const poolHeight = Math.max(4, totalFlow * scale);
  const poolY = top + Math.max(0, (height - 8 - top - poolHeight) / 2);

  const poolSegments = (nodes: SankeyNode[]) => {
    const segments = nodes.map((node) => Math.max(2, node.value * scale));
    return segments.map((segment, index) => ({
      segment,
      offset: segments.slice(0, index).reduce((sum, value) => sum + value, 0),
    }));
  };
  const inflowSegments = poolSegments(leftNodes);
  const outflowSegments = poolSegments(rightNodes);
  const inflowPaths = leftNodes.map((node, index) => {
    const { segment, offset } = inflowSegments[index];
    return {
      node,
      path: sankeyPath(
        leftX + nodeWidth, node.y, node.y + node.height,
        poolX, poolY + offset, poolY + offset + segment,
      ),
    };
  });
  const outflowPaths = rightNodes.map((node, index) => {
    const { segment, offset } = outflowSegments[index];
    return {
      node,
      path: sankeyPath(
        poolX + nodeWidth, poolY + offset, poolY + offset + segment,
        rightX, node.y, node.y + node.height,
      ),
    };
  });

  const renderLabel = (node: SankeyNode, side: "left" | "right") => {
    const x = side === "left" ? leftX - 7 : rightX + nodeWidth + 7;
    const anchor = side === "left" ? "end" : "start";
    const centerY = node.y + node.height / 2;
    return (
      <g key={`${side}-label-${node.label}`}>
        <text className="sankey-node-name" x={x} y={centerY - 1} textAnchor={anchor}>
          {truncateLabel(node.label, 16)}
        </text>
        <text className="sankey-node-value flow-value" x={x} y={centerY + 11} textAnchor={anchor}>
          {compactMoney(node.value)}
        </text>
      </g>
    );
  };

  return (
    <svg
      className="sankey"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={valuesHidden
        ? "Diagrama de fluxo do dinheiro do mês, com valores ocultos"
        : `Diagrama de fluxo do dinheiro do mês: ${sources.map((s) => `${s.label} ${money.format(s.value)}`).join(", ")} para ${destinations.map((d) => `${d.label} ${money.format(d.value)}`).join(", ")}`}
    >
      <text className="sankey-pool-label" x={width / 2} y={13} textAnchor="middle">{balance < 0 ? "Total que saiu" : "Receitas do mês"}</text>
      {inflowPaths.map(({ node, path }) => (
        <path key={`in-${node.label}`} d={path} fill={node.color} opacity={0.38}>
          <title>{valuesHidden ? node.label : `${node.label}: ${money.format(node.value)}`}</title>
        </path>
      ))}
      {outflowPaths.map(({ node, path }) => (
        <path key={`out-${node.label}`} d={path} fill={node.color} opacity={0.42}>
          <title>{valuesHidden ? node.label : `${node.label}: ${money.format(node.value)}`}</title>
        </path>
      ))}
      {leftNodes.map((node) => (
        <rect key={`left-${node.label}`} x={leftX} y={node.y} width={nodeWidth} height={node.height} rx={3} fill={node.color}>
          <title>{valuesHidden ? node.label : `${node.label}: ${money.format(node.value)}`}</title>
        </rect>
      ))}
      <rect x={poolX} y={poolY} width={nodeWidth} height={poolHeight} rx={3} fill={POOL_COLOR}>
        <title>{valuesHidden ? "Total do fluxo" : `${balance < 0 ? "Total que saiu" : "Receitas do mês"}: ${money.format(totalFlow)}`}</title>
      </rect>
      {rightNodes.map((node) => (
        <rect key={`right-${node.label}`} x={rightX} y={node.y} width={nodeWidth} height={node.height} rx={3} fill={node.color}>
          <title>{valuesHidden ? node.label : `${node.label}: ${money.format(node.value)}`}</title>
        </rect>
      ))}
      {leftNodes.map((node) => renderLabel(node, "left"))}
      {rightNodes.map((node) => renderLabel(node, "right"))}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Treemap: categorias de gasto que mais pesam                        */
/* ------------------------------------------------------------------ */

type TreemapTile = FlowSlice & { x: number; y: number; width: number; height: number };

/** Squarified treemap em coordenadas percentuais (0–100). */
function squarify(slices: FlowSlice[]): TreemapTile[] {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total <= 0) return [];
  const items = slices.map((slice) => ({ ...slice, area: (slice.value / total) * 10000 }));
  const tiles: TreemapTile[] = [];
  let rect = { x: 0, y: 0, width: 100, height: 100 };
  let row: typeof items = [];

  const worstRatio = (rowItems: typeof items, side: number) => {
    const rowArea = rowItems.reduce((sum, item) => sum + item.area, 0);
    if (!rowArea || !side) return Number.POSITIVE_INFINITY;
    const thickness = rowArea / side;
    return Math.max(...rowItems.map((item) => {
      const length = item.area / thickness;
      return Math.max(thickness / length, length / thickness);
    }));
  };

  const layoutRow = () => {
    const rowArea = row.reduce((sum, item) => sum + item.area, 0);
    if (rect.width >= rect.height) {
      const thickness = rowArea / rect.height;
      let y = rect.y;
      row.forEach((item) => {
        const height = item.area / thickness;
        tiles.push({ label: item.label, value: item.value, color: item.color, x: rect.x, y, width: thickness, height });
        y += height;
      });
      rect = { x: rect.x + thickness, y: rect.y, width: rect.width - thickness, height: rect.height };
    } else {
      const thickness = rowArea / rect.width;
      let x = rect.x;
      row.forEach((item) => {
        const width = item.area / thickness;
        tiles.push({ label: item.label, value: item.value, color: item.color, x, y: rect.y, width, height: thickness });
        x += width;
      });
      rect = { x: rect.x, y: rect.y + thickness, width: rect.width, height: rect.height - thickness };
    }
    row = [];
  };

  items.forEach((item) => {
    const side = Math.min(rect.width, rect.height);
    if (row.length && worstRatio([...row, item], side) > worstRatio(row, side)) layoutRow();
    row.push(item);
  });
  if (row.length) layoutRow();
  return tiles;
}

function TreemapChart({ expenseTotal, expenseByCategory, valuesHidden }: {
  expenseTotal: number;
  expenseByCategory: FlowSlice[];
  valuesHidden: boolean;
}) {
  const tiles = squarify(capSlices(expenseByCategory, 8, "Outras categorias"));
  return (
    <div
      className="treemap"
      role="img"
      aria-label={valuesHidden
        ? "Mapa das categorias de gasto do mês, com valores ocultos"
        : `Mapa das categorias de gasto do mês: ${tiles.map((tile) => `${tile.label} ${money.format(tile.value)} (${percent(tile.value, expenseTotal)} das despesas)`).join(", ")}`}
    >
      {tiles.map((tile) => {
        const showName = tile.width >= 17 && tile.height >= 15;
        const showValue = tile.width >= 22 && tile.height >= 26;
        const dark = isLightColor(tile.color);
        return (
          <div
            key={tile.label}
            className={`treemap-tile ${dark ? "dark-text" : ""}`}
            title={valuesHidden ? tile.label : `${tile.label}: ${money.format(tile.value)} · ${percent(tile.value, expenseTotal)} das despesas`}
            style={{
              left: `${tile.x}%`,
              top: `${tile.y}%`,
              width: `${tile.width}%`,
              height: `${tile.height}%`,
              background: tile.color,
            }}
          >
            {showName && <strong>{tile.label}</strong>}
            {showValue && (
              <span className="flow-value">{compactMoney(tile.value)} · {percent(tile.value, expenseTotal)}</span>
            )}
            {!showName && tile.width >= 9 && tile.height >= 11 && (
              <span className="treemap-tile-share flow-value">{percent(tile.value, expenseTotal)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */

export function MonthFlowCharts({
  monthLabel,
  incomeTotal,
  expenseTotal,
  incomeByCategory,
  expenseByCategory,
  ready,
  valuesHidden,
}: MonthFlowChartsProps) {
  const balance = incomeTotal - expenseTotal;
  const hasFlow = incomeTotal > 0 || expenseTotal > 0;
  const baseNote = "Mesma base do saldo: receitas frequentes e movimentações do mês, contas recorrentes, faturas de cartão e compromissos em andamento.";

  return (
    <>
      <article className="panel flow-panel waterfall-panel">
        <PanelHeading
          kicker="CASCATA DO MÊS"
          title={`Para onde foi o dinheiro em ${monthLabel.toLocaleLowerCase("pt-BR")}`}
          subtitle="Receitas, cada categoria de despesa e o que sobra no fim (valores em R$)."
        />
        {!ready ? (
          <ChartSkeleton variant="waterfall" label="a cascata do mês" />
        ) : hasFlow ? (
          <WaterfallChart
            incomeTotal={incomeTotal}
            expenseByCategory={expenseByCategory}
            balance={balance}
            valuesHidden={valuesHidden}
          />
        ) : (
          <EmptyState>
            Cadastre uma receita ou uma despesa e a cascata do mês aparece aqui, do total recebido até a sobra.
          </EmptyState>
        )}
        <p className="flow-note">{baseNote}</p>
      </article>

      <div className="flow-charts-row">
        <article className="panel flow-panel">
          <PanelHeading
            kicker="FLUXO DO DINHEIRO"
            title="De onde vem, para onde vai"
            subtitle="Fontes de receita à esquerda; gastos e sobra à direita."
          />
          {!ready ? (
            <ChartSkeleton variant="sankey" label="o fluxo do dinheiro" />
          ) : hasFlow ? (
            <SankeyChart
              incomeTotal={incomeTotal}
              expenseTotal={expenseTotal}
              incomeByCategory={incomeByCategory}
              expenseByCategory={expenseByCategory}
              balance={balance}
              valuesHidden={valuesHidden}
            />
          ) : (
            <EmptyState>
              Com receitas e despesas lançadas, o fluxo mostra quanto de cada entrada vai para cada categoria.
            </EmptyState>
          )}
          {ready && balance < 0 && hasFlow && (
            <p className="flow-note">
              As despesas passaram das receitas; a diferença entra como “Faltou no mês” para o fluxo fechar.
            </p>
          )}
        </article>

        <article className="panel flow-panel">
          <PanelHeading
            kicker="PESO DE CADA GASTO"
            title="Categorias que mais pesam"
            subtitle="Quanto maior o bloco, maior a parte das despesas do mês."
          />
          {!ready ? (
            <ChartSkeleton variant="treemap" label="as categorias que mais pesam" />
          ) : expenseTotal > 0 ? (
            <TreemapChart
              expenseTotal={expenseTotal}
              expenseByCategory={expenseByCategory}
              valuesHidden={valuesHidden}
            />
          ) : (
            <EmptyState>
              Nenhuma despesa considerada neste mês ainda. Lance uma movimentação, conta recorrente ou compra no cartão para ver o peso de cada categoria.
            </EmptyState>
          )}
          {ready && expenseTotal > 0 && (
            <p className="flow-note">
              Total de despesas do mês: <b className="flow-value">{money.format(expenseTotal)}</b>. Toque ou passe o mouse em um bloco para ver o valor exato.
            </p>
          )}
        </article>
      </div>
    </>
  );
}
