import { PageIntro, Hint } from "@/components/hint";
import {
  CurrencyConverter,
  LandConverter,
} from "@/components/weetjes-converters";
import { formatAmsterdamDateTime } from "@/lib/format";
import {
  FOOTBALL_PITCH_M2,
  HECTARE_M2,
  MANZANA_M2,
  MANZANA_VARAS_CUADRADAS,
  VARA_CUADRADA_M2,
  VARA_METERS,
} from "@/lib/land-measures";
import { getFxRates } from "@/lib/queries";

function formatRate(value: number, digits = 4) {
  return new Intl.NumberFormat("nl-NL", {
    maximumFractionDigits: digits,
    minimumFractionDigits: Math.min(2, digits),
  }).format(value);
}

function AreaBar({
  label,
  detail,
  m2,
  max,
}: {
  label: string;
  detail: string;
  m2: number;
  max: number;
}) {
  const width = Math.max(8, (m2 / max) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">{detail}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-secondary">
        <div
          className="h-full rounded-full bg-[var(--canopy)]"
          style={{ width: `${width}%` }}
        />
      </div>
    </div>
  );
}

export default async function WeetjesPage() {
  const rates = await getFxRates();
  const eurNio = rates.eurUsd * rates.nioPerUsd;
  const asOf = rates.asOf
    ? formatAmsterdamDateTime(rates.asOf)
    : null;

  return (
    <div>
      <PageIntro
        title="Weetjes"
        description="Koersen, landmaten en een paar vaste feiten over Ometepe, zodat iedereen dezelfde getallen gebruikt."
        hint="De koersen komen uit dezelfde live bron als het kasboek. Landmaten volgen de Nicaraguaanse wet van 1902."
      />

      <section className="rounded-2xl border bg-card/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-heading text-xl font-semibold">Wisselkoers</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {rates.source === "live"
                ? "Live koers"
                : "Laatst opgeslagen koers, de live bron was niet bereikbaar"}
              {asOf ? ` · ${asOf} (Amsterdamse tijd)` : ""}
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <RateCard
            title="1 euro"
            lines={[
              `${formatRate(rates.eurUsd)} dollar`,
              `${formatRate(eurNio, 2)} córdoba`,
            ]}
          />
          <RateCard
            title="1 dollar"
            lines={[
              `${formatRate(rates.eurUsd > 0 ? 1 / rates.eurUsd : 0)} euro`,
              `${formatRate(rates.nioPerUsd, 2)} córdoba`,
            ]}
          />
          <RateCard
            title="1 córdoba"
            lines={[
              `${formatRate(rates.nioPerUsd > 0 ? 1 / rates.nioPerUsd : 0, 4)} dollar`,
              `${formatRate(eurNio > 0 ? 1 / eurNio : 0, 4)} euro`,
            ]}
          />
        </div>
        <CurrencyConverter rates={rates} />
      </section>

      <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Landmaten</h2>
        <Hint>
          In Nicaragua is 1 manzana 10.000 varas cuadradas. Met de vara van
          0,83965 m is dat 7.050,12 m². Mensen ronden vaak af naar 7.000 m²;
          deze pagina gebruikt de wettelijke maat.
        </Hint>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <RateCard
            title="1 manzana"
            lines={[
              `${formatRate(MANZANA_M2, 2)} m²`,
              `${formatRate(MANZANA_VARAS_CUADRADAS, 0)} v²`,
            ]}
          />
          <RateCard
            title="1 vara cuadrada"
            lines={[
              `${formatRate(VARA_CUADRADA_M2, 4)} m²`,
              `1 vara = ${formatRate(VARA_METERS, 5)} m`,
            ]}
          />
          <RateCard
            title="1 m²"
            lines={[
              `${formatRate(1 / VARA_CUADRADA_M2, 4)} v²`,
              `${formatRate(1 / MANZANA_M2, 6)} manzana`,
            ]}
          />
        </div>

        <div className="mt-6 space-y-4">
          <h3 className="font-heading text-lg font-semibold">Hoe groot is dat</h3>
          <AreaBar
            label="1 hectare"
            detail="10.000 m²"
            m2={HECTARE_M2}
            max={HECTARE_M2}
          />
          <AreaBar
            label="Voetbalveld"
            detail="105 × 68 m · 7.140 m²"
            m2={FOOTBALL_PITCH_M2}
            max={HECTARE_M2}
          />
          <AreaBar
            label="1 manzana"
            detail="7.050,12 m²"
            m2={MANZANA_M2}
            max={HECTARE_M2}
          />
          <p className="text-sm text-muted-foreground">
            Een manzana is ongeveer 70% van een hectare, en bijna even groot als
            een voetbalveld van 105 bij 68 meter.
          </p>
        </div>
        <LandConverter />
      </section>

      <section className="mt-6 rounded-2xl border bg-card/90 p-5 shadow-sm">
        <h2 className="font-heading text-xl font-semibold">Ometepe</h2>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Fact
            title="Eiland in het meer"
            body="Ometepe ligt in het Cocibolcameer, het grote meer van Nicaragua. Het eiland is ontstaan uit twee vulkanen die met een smalle landtong aan elkaar vastzitten."
          />
          <Fact
            title="Twee vulkanen"
            body="Concepción is de hoge, kegelvormige vulkaan. Maderas is lager en begroeid, met een kratermeer. Samen vormen ze het silhouet van het eiland."
          />
          <Fact
            title="Biosfeerreservaat"
            body="Ometepe is in 2010 door UNESCO aangewezen als biosfeerreservaat, vanwege het meer, de vulkanen en de natuur op en rond het eiland."
          />
        </div>
      </section>
    </div>
  );
}

function RateCard({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="rounded-xl border bg-background/70 px-4 py-3">
      <p className="text-sm text-muted-foreground">{title}</p>
      {lines.map((line) => (
        <p key={line} className="mt-1 font-medium">
          {line}
        </p>
      ))}
    </div>
  );
}

function Fact({ title, body }: { title: string; body: string }) {
  return (
    <article className="rounded-xl border bg-background/70 px-4 py-4">
      <h3 className="font-heading text-lg font-semibold">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
    </article>
  );
}
