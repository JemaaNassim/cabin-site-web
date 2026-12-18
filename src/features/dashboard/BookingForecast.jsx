import PropTypes from "prop-types";
import { useState, useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Legend,
  ReferenceArea,
} from "recharts";
import { useDarkMode } from "../../context/DarkModeContext";
import styled from "styled-components";
import DashboardBox from "./DashboardBox";
import Heading from "../../ui/Heading";
import { useBookingForecast } from "./useBookingForecast";
import { getBookingsAfterDate } from "../../services/apiBookings";
import { useQuery } from "@tanstack/react-query";
import { HiCalendar, HiSun, HiCloud, HiSparkles, HiArrowUp, HiArrowDown, HiMinus, HiCurrencyDollar, HiChartBar } from "react-icons/hi2";
import { format, subDays } from "date-fns";

const StyledForecastChart = styled(DashboardBox)`
  grid-column: 1 / -1;

  & .recharts-cartesian-grid-horizontal line,
  & .recharts-cartesian-grid-vertical line {
    stroke: var(--color-grey-300);
  }
`;

const TrainingView = styled.div`
  padding: 2rem;
  text-align: center;
  
  h3 { margin: 0 0 1rem; color: var(--color-grey-700); }
  
  progress {
    width: 100%;
    height: 8px;
    border-radius: 4px;
    overflow: hidden;
  }
  
  progress::-webkit-progress-bar { background: var(--color-grey-200); }
  progress::-webkit-progress-value { 
    background: linear-gradient(90deg, var(--color-brand-500), var(--color-brand-600));
    transition: width 0.3s ease;
  }
  
  p { margin: 0.5rem 0 0; color: var(--color-grey-500); font-size: 14px; }
`;

const ForecastGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 1rem;
`;

const ForecastDay = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 12px 16px;
  border-radius: 12px;
  border: 1px solid ${({ $borderColor }) => $borderColor};
  background: ${({ $bgColor }) => $bgColor};
  color: ${({ $textColor }) => $textColor};
  min-width: 90px;
  transition: transform 0.2s, box-shadow 0.2s;
  cursor: default;
  position: relative;
  
  &:hover {
    transform: translateY(-3px);
    box-shadow: 0 6px 16px rgba(0,0,0,0.12);
  }
  
  strong { font-size: 11px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px; }
  span.main-value { font-size: 22px; font-weight: 700; font-family: "Sono"; line-height: 1; }
  span.sub-value { font-size: 11px; font-weight: 500; opacity: 0.8; margin-top: 2px; }
`;

const ConfidenceBadge = styled.span`
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 9px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.3px;
  background: ${({ $color }) => $color}20;
  color: ${({ $color }) => $color};
`;

const FeatureIcons = styled.div`
  display: flex;
  gap: 3px;
  margin-top: 8px;
  font-size: 10px;
`;

const FeatureIcon = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: ${({ $bg }) => $bg};
  color: ${({ $color }) => $color};
`;

const LegendItem = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-right: 24px;
  font-size: 13px;
  color: var(--color-grey-600);
  
  svg { flex-shrink: 0; }
`;

const TrendIndicator = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: ${({ $trend }) => $trend === 'up' ? '#22c55e' : $trend === 'down' ? '#ef4444' : '#6b7280'};
  
  svg { font-size: 14px; }
`;

const StatCard = styled.div`
  background: white;
  border: 1px solid var(--color-grey-200);
  border-radius: 12px;
  padding: 16px 20px;
  min-width: 160px;
  flex: 1;
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  
  &.highlight {
    border-color: var(--color-brand-300);
    background: linear-gradient(135deg, var(--color-brand-50), white);
  }
`;

const StatLabel = styled.div`
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  color: var(--color-grey-500);
  margin-bottom: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
`;

const StatValue = styled.div`
  font-size: 24px;
  font-weight: 700;
  font-family: "Sono";
  color: var(--color-grey-800);
`;

const StatSubValue = styled.div`
  font-size: 12px;
  color: var(--color-grey-500);
  margin-top: 4px;
`;

const WeekSummary = styled.div`
  background: var(--color-grey-50);
  border: 1px solid var(--color-grey-200);
  border-radius: 12px;
  padding: 16px;
  margin-top: 1rem;
`;

const WeekRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 0;
  border-bottom: 1px solid var(--color-grey-200);
  
  &:last-child { border-bottom: none; }
`;

const WeekInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
`;

const WeekLabel = styled.strong`
  font-size: 13px;
  color: var(--color-grey-700);
  min-width: 100px;
`;

const WeekStats = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  font-size: 13px;
`;

const WeekStat = styled.span`
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--color-grey-600);
  
  &.bookings { color: var(--color-brand-600); font-weight: 600; }
  &.revenue { color: #22c55e; font-weight: 600; }
  &.confidence { color: #8b5cf6; }
`;

const SectionHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;
  flex-wrap: wrap;
  gap: 1rem;
`;

const ViewToggle = styled.div`
  display: flex;
  gap: 4px;
  background: var(--color-grey-100);
  padding: 4px;
  border-radius: 8px;
`;

const ViewButton = styled.button`
  padding: 6px 12px;
  border: none;
  background: ${({ $active }) => $active ? 'white' : 'transparent'};
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
  color: ${({ $active }) => $active ? 'var(--color-brand-600)' : 'var(--color-grey-600)'};
  cursor: pointer;
  box-shadow: ${({ $active }) => $active ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'};
  transition: all 0.2s;
  
  &:hover {
    color: var(--color-brand-600);
  }
`;

function BookingForecastContent({ bookings }) {
  const { isDarkMode } = useDarkMode();

  const [viewMode, setViewMode] = useState('days'); // 'days' | 'weeks'

  const {
    forecastData,
    metrics,
    isTraining,
    trainingProgress,
    error,
    lastTrained,
    isReady,
    retrain,
  } = useBookingForecast(bookings, {
    lookbackDays: 90,
    forecastDays: 30,
  });

  const colors = isDarkMode
    ? {
        forecast: { stroke: "#f59e0b", fill: "rgba(245, 158, 11, 0.15)" },
        confidence: "rgba(245, 158, 11, 0.1)",
        text: "#e5e7eb",
        background: "#18212f",
        grid: "#374151",
      }
    : {
        forecast: { stroke: "#d97706", fill: "rgba(217, 119, 6, 0.1)" },
        confidence: "rgba(217, 119, 6, 0.1)",
        text: "#374151",
        background: "#fff",
        grid: "#e5e7eb",
      };

  // Calculer panier moyen historique
  const avgBookingValue = bookings?.length
    ? bookings.reduce((sum, b) => sum + (b.totalPrice || 0), 0) / bookings.length
    : 150;

  // Tendance réelle entre deux prévisions consécutives
  const getTrend = (index) => {
    if (index <= 0) return 'neutral';
    const current = forecastData[index]?.forecast ?? 0;
    const previous = forecastData[index - 1]?.forecast ?? 0;
    if (current > previous) return 'up';
    if (current < previous) return 'down';
    return 'neutral';
  };

  // Grouper par semaine
  const weeklyData = useMemo(() => {
    const weeks = [];
    let currentWeek = [];
    
    forecastData.forEach((day, i) => {
      currentWeek.push(day);
      if (currentWeek.length === 7 || i === forecastData.length - 1) {
        const totalBookings = currentWeek.reduce((sum, d) => sum + d.forecast, 0);
        const avgConfidence = currentWeek.reduce((sum, d) => sum + (d.confidence || 0.5), 0) / currentWeek.length;
        const estimatedRevenue = totalBookings * avgBookingValue;
        
        weeks.push({
          label: `Sem ${format(currentWeek[0].date, 'w')}`,
          startDate: format(currentWeek[0].date, 'dd MMM'),
          endDate: format(currentWeek[currentWeek.length - 1].date, 'dd MMM'),
          days: currentWeek,
          totalBookings,
          avgConfidence,
          estimatedRevenue,
        });
        currentWeek = [];
      }
    });
    return weeks;
  }, [forecastData, avgBookingValue]);

  if (isTraining) {
    return (
      <StyledForecastChart>
        <Heading as="h2">Prévision des réservations (30 jours)</Heading>
        <TrainingView>
          <h3>🧠 Entraînement du modèle IA enrichi...</h3>
          <progress value={trainingProgress} max="100" />
          <p>{trainingProgress}% complété • Jours fériés + Météo + Historique 90j</p>
        </TrainingView>
      </StyledForecastChart>
    );
  }

  if (error) {
    return (
      <StyledForecastChart>
        <Heading as="h2">Prévision des réservations</Heading>
        <div style={{ padding: "2rem", textAlign: "center", color: "var(--color-red-600)" }}>
          <p>Erreur: {error}</p>
          <button 
            onClick={retrain} 
            style={{ marginTop: "1rem", padding: "8px 16px", background: "var(--color-brand-600)", color: "white", border: "none", borderRadius: "6px", cursor: "pointer" }}
          >
            Réessayer
          </button>
        </div>
      </StyledForecastChart>
    );
  }

  if (!isReady) {
    return (
      <StyledForecastChart>
        <Heading as="h2">Prévision des réservations (30 jours)</Heading>
        <div style={{ padding: "2rem", textAlign: "center", color: "var(--color-grey-500)" }}>
          <p>Préparation des données...</p>
        </div>
      </StyledForecastChart>
    );
  }

  // Données pour le graphique
  const chartData = forecastData.map((day, i) => ({
    label: day.label,
    forecast: day.forecast,
    confidence: day.confidence ?? 0.7,
    upperBound:
      day.upperBound ?? Math.ceil(day.forecast / (day.confidence || 0.7)),
    lowerBound:
      day.lowerBound ??
      Math.max(0, Math.floor(day.forecast * (day.confidence || 0.7))),
    isHoliday: day.features?.isHoliday,
    isSchoolHoliday: day.features?.isSchoolHoliday,
    weatherScore: day.features?.weatherScore,
    tempMax: day.features?.tempMax,
    precip: day.features?.precip,
    estimatedRevenue: day.forecast * avgBookingValue,
    trend: day.trend ?? getTrend(i),
  }));

  const totalBookings = forecastData.reduce((sum, d) => sum + d.forecast, 0);
  const totalRevenue = totalBookings * avgBookingValue;
  const avgConfidence = forecastData.reduce((sum, d) => sum + (d.confidence || 0.7), 0) / forecastData.length;

  const sevenDaysAgo = subDays(new Date(), 7);
  const lastWeekActual = bookings.filter(
    (booking) => booking.created_at && new Date(booking.created_at) >= sevenDaysAgo
  ).length;
  const firstWeekForecast = forecastData
    .slice(0, 7)
    .reduce((sum, day) => sum + day.forecast, 0);
  const weeklyDelta =
    lastWeekActual > 0
      ? Math.round(((firstWeekForecast - lastWeekActual) / lastWeekActual) * 100)
      : null;

  return (
    <StyledForecastChart>
      <SectionHeader>
        <Heading as="h2" style={{ margin: 0 }}>Prévision des réservations (30 jours)</Heading>
        
        <div style={{ display: "flex", alignItems: "center", gap: "16px", flexWrap: "wrap" }}>
          <ViewToggle>
            <ViewButton 
              $active={viewMode === 'days'}
              onClick={() => setViewMode('days')}
            >
              <HiChartBar size={14} /> Jours
            </ViewButton>
            <ViewButton 
              $active={viewMode === 'weeks'}
              onClick={() => setViewMode('weeks')}
            >
              <HiCalendar size={14} /> Semaines
            </ViewButton>
          </ViewToggle>
          
          {lastTrained && (
            <span style={{ fontSize: "12px", color: "var(--color-grey-500)" }}>
              Modèle mis à jour: {lastTrained.toLocaleString()}
            </span>
          )}
          <button 
            onClick={retrain}
            style={{ 
              padding: "6px 12px", 
              background: "var(--color-brand-100)", 
              color: "var(--color-brand-700)", 
              border: "none", 
              borderRadius: "6px", 
              cursor: "pointer",
              fontSize: "12px",
              fontWeight: 500,
            }}
            title="Réentraîner le modèle"
          >
            🔄 Réentraîner
          </button>
        </div>
      </SectionHeader>

      {/* KPIs Principaux */}
      <div style={{ display: "flex", gap: "16px", marginBottom: "1.5rem", flexWrap: "wrap" }}>
        <StatCard className="highlight">
          <StatLabel><HiChartBar size={14} /> Réservations totales</StatLabel>
          <StatValue>{totalBookings}</StatValue>
          <StatSubValue>
            {weeklyDelta === null
              ? `7 premiers jours prévus : ${firstWeekForecast}`
              : `${weeklyDelta >= 0 ? "+" : ""}${weeklyDelta}% vs 7 derniers jours observés (${lastWeekActual})`}
          </StatSubValue>
        </StatCard>
        <StatCard>
          <StatLabel><HiCurrencyDollar size={14} /> Revenus estimés</StatLabel>
          <StatValue>${Math.round(totalRevenue).toLocaleString()}</StatValue>
          <StatSubValue>Panier moyen: $${Math.round(avgBookingValue)}</StatSubValue>
        </StatCard>
        <StatCard>
          <StatLabel><HiSparkles size={14} /> Couverture validation</StatLabel>
          <StatValue>{Math.round(avgConfidence * 100)}%</StatValue>
          <StatSubValue>
            {metrics
              ? `MAE ${metrics.mae} rés./j · RMSE ${metrics.rmse}`
              : "Intervalle de prédiction (résidus)"}
          </StatSubValue>
        </StatCard>
        <StatCard>
          <StatLabel><HiCalendar size={14} /> Jours fériés / Vacances</StatLabel>
          <StatValue>
            {forecastData.filter(d => d.features?.isHoliday).length} / {forecastData.filter(d => d.features?.isSchoolHoliday).length}
          </StatValue>
          <StatSubValue>Impact positif attendu</StatSubValue>
        </StatCard>
      </div>

      {/* Légende features */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "1rem", paddingBottom: "1rem", borderBottom: "1px solid var(--color-grey-200)" }}>
        <LegendItem><HiCalendar style={{ color: "#f59e0b" }} size={16} /> Jour férié</LegendItem>
        <LegendItem><HiSparkles style={{ color: "#8b5cf6" }} size={16} /> Vacances scolaires</LegendItem>
        <LegendItem><HiSun style={{ color: "#22c55e" }} size={16} /> Beau temps</LegendItem>
        <LegendItem><HiCloud style={{ color: "#3b82f6" }} size={16} /> Pluie</LegendItem>
        <LegendItem><div style={{ width: 12, height: 12, borderRadius: "50%", background: "var(--color-brand-500)" }} /> Prévision</LegendItem>
        <LegendItem><div style={{ width: 12, height: 12, borderRadius: "50%", background: "rgba(217, 119, 6, 0.15)", border: "1px dashed var(--color-brand-400)" }} /> Intervalle confiance</LegendItem>
      </div>

      {/* Graphique avec bande de confiance */}
      <ResponsiveContainer height={340} width="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="forecastGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={colors.forecast.stroke} stopOpacity={0.3} />
              <stop offset="95%" stopColor={colors.forecast.stroke} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="confidenceGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={colors.forecast.stroke} stopOpacity={0.08} />
              <stop offset="100%" stopColor={colors.forecast.stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          
          <XAxis
            dataKey="label"
            tick={{ fill: colors.text, fontSize: 11 }}
            tickLine={{ stroke: colors.grid }}
            axisLine={{ stroke: colors.grid }}
            interval={viewMode === 'days' && forecastData.length > 20 ? "preserveStartEnd" : 0}
          />
          <YAxis
            tick={{ fill: colors.text, fontSize: 11 }}
            tickLine={{ stroke: colors.grid }}
            axisLine={{ stroke: colors.grid }}
            domain={["auto", "auto"]}
            label={{ value: "Réservations", angle: -90, position: "insideLeft", offset: 10, fill: colors.text, fontSize: 11 }}
          />
          <CartesianGrid strokeDasharray="4" stroke={colors.grid} vertical={false} />
          
          {/* Bande de confiance (upper/lower bounds) */}
          <ReferenceArea
            x1={chartData[0]?.label}
            x2={chartData[chartData.length - 1]?.label}
            y1={chartData.map(d => d.upperBound)}
            y2={chartData.map(d => d.lowerBound)}
            fill="url(#confidenceGradient)"
            stroke="none"
          />
          
          <Tooltip
            contentStyle={{
              backgroundColor: colors.background,
              border: `1px solid ${colors.grid}`,
              borderRadius: "8px",
              boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
              minWidth: 220,
            }}
            formatter={(value, name) => {
              const day = chartData.find((d) => d.forecast === value);
              if (day) {
                const conf = Math.round((day.confidence || 0.7) * 100);
                return [
                  `${day.forecast} réservations (${conf}% confiance)`,
                  `Fourchette: ${day.lowerBound} - ${day.upperBound} | Revenus: $${Math.round(day.estimatedRevenue)}`,
                  `Jour férié: ${day.isHoliday ? "Oui" : "Non"} | Vacances: ${day.isSchoolHoliday ? "Oui" : "Non"}`,
                  `Météo: ${day.tempMax}°C / ${day.precip}mm | Tendance: ${day.trend === 'up' ? '↑' : day.trend === 'down' ? '↓' : '→'}`,
                ];
              }
              return [`${value} réservations`, name];
            }}
            labelFormatter={(label) => `📅 ${label}`}
          />
          <Legend
            wrapperStyle={{ paddingTop: "10px" }}
            formatter={(value) => <span style={{ color: colors.text }}>{value}</span>}
          />
          
          {/* Prévision principale */}
          <Area
            dataKey="forecast"
            type="monotone"
            stroke={colors.forecast.stroke}
            fill="url(#forecastGradient)"
            strokeWidth={2.5}
            name="Prévision IA"
            dot={false}
            activeDot={{ r: 6, strokeWidth: 2, fill: colors.background, stroke: colors.forecast.stroke }}
          />
          
          {/* Bornes sup/inf en pointillés */}
          <Area
            dataKey="upperBound"
            type="monotone"
            stroke={colors.forecast.stroke}
            strokeWidth={1}
            strokeDasharray="4 4"
            fill="none"
            name="Borne haute"
            dot={false}
            isAnimationActive={false}
          />
          <Area
            dataKey="lowerBound"
            type="monotone"
            stroke={colors.forecast.stroke}
            strokeWidth={1}
            strokeDasharray="4 4"
            fill="none"
            name="Borne basse"
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>

      {/* Vue Semaines */}
      {viewMode === 'weeks' && (
        <WeekSummary>
          <h4 style={{ margin: "0 0 12px", fontSize: "14px", color: "var(--color-grey-700)" }}>Résumé par semaine</h4>
          {weeklyData.map((week, i) => (
            <WeekRow key={i}>
              <WeekInfo>
                <WeekLabel>{week.label}</WeekLabel>
                <span style={{ fontSize: "12px", color: "var(--color-grey-500)" }}>
                  {week.startDate} – {week.endDate}
                </span>
              </WeekInfo>
              <WeekStats>
                <WeekStat className="bookings">
                  <HiChartBar size={14} /> {week.totalBookings} réservations
                </WeekStat>
                <WeekStat className="revenue">
                  <HiCurrencyDollar size={14} /> ${Math.round(week.estimatedRevenue).toLocaleString()}
                </WeekStat>
                <WeekStat className="confidence">
                  <HiSparkles size={14} /> {Math.round(week.avgConfidence * 100)}% confiance
                </WeekStat>
              </WeekStats>
            </WeekRow>
          ))}
        </WeekSummary>
      )}

      {/* Vue Jours détaillés */}
      {viewMode === 'days' && (
        <div style={{ marginTop: "1rem" }}>
          <ForecastGrid>
            {forecastData.slice(0, 21).map((day, i) => {
              const isHoliday = day.features?.isHoliday;
              const isSchoolHoliday = day.features?.isSchoolHoliday;
              const weatherScore = day.features?.weatherScore ?? 0.5;
              const tempMax = day.features?.tempMax ?? 20;
              const precip = day.features?.precip ?? 0;
              const confidence = day.confidence ?? 0.7;
              const estimatedRevenue = day.forecast * avgBookingValue;
              const trend = getTrend(i);

              // Couleur confiance
              let confColor, confLabel;
              if (confidence > 0.8) { confColor = "#22c55e"; confLabel = "Élevée"; }
              else if (confidence > 0.6) { confColor = "#f59e0b"; confLabel = "Moyenne"; }
              else { confColor = "#ef4444"; confLabel = "Faible"; }

              // Couleurs basées sur prévision + features
              let $bgColor, $textColor, $borderColor;
              if (day.forecast > 2) {
                $bgColor = isDarkMode ? "#14532d" : "#dcfce7";
                $textColor = isDarkMode ? "#bbf7d0" : "#166534";
                $borderColor = isDarkMode ? "#22c55e" : "#22c55e";
              } else if (day.forecast > 0) {
                $bgColor = isDarkMode ? "#713f12" : "#fef3c7";
                $textColor = isDarkMode ? "#fde68a" : "#92400e";
                $borderColor = isDarkMode ? "#f59e0b" : "#f59e0b";
              } else {
                $bgColor = isDarkMode ? "#1e293b" : "#f8fafc";
                $textColor = isDarkMode ? "#94a3b8" : "#64748b";
                $borderColor = "transparent";
              }

              if (isHoliday) {
                $borderColor = "#f59e0b";
                $bgColor = isDarkMode ? "rgba(245, 158, 11, 0.15)" : "#fefce8";
              }
              if (isSchoolHoliday) {
                $borderColor = "#8b5cf6";
                $bgColor = isDarkMode ? "rgba(139, 92, 246, 0.15)" : "#faf5ff";
              }

              return (
                <ForecastDay
                  key={i}
                  $bgColor={$bgColor}
                  $textColor={$textColor}
                  $borderColor={$borderColor}
                  title={`${day.label}: ${day.forecast} réservations (${Math.round(confidence*100)}% conf.)${isHoliday ? " • Jour férié" : ""}${isSchoolHoliday ? " • Vacances" : ""} • ${tempMax}°C / ${precip}mm • $${Math.round(estimatedRevenue)}`}
                >
                  <ConfidenceBadge $color={confColor}>{confLabel}</ConfidenceBadge>
                  <strong>{day.label}</strong>
                  <span className="main-value">{day.forecast}</span>
                  <span className="sub-value">
                    <TrendIndicator $trend={trend}>
                      {trend === 'up' && <HiArrowUp size={12} />}
                      {trend === 'down' && <HiArrowDown size={12} />}
                      {trend === 'neutral' && <HiMinus size={12} />}
                    </TrendIndicator>
                  </span>
                  <span className="sub-value" style={{ color: confColor }}>
                    $${Math.round(estimatedRevenue)} • {Math.round(confidence * 100)}%
                  </span>
                  <FeatureIcons>
                    {isHoliday && (
                      <FeatureIcon $bg="#fefce8" $color="#f59e0b" title="Jour férié"><HiCalendar size={12} /></FeatureIcon>
                    )}
                    {isSchoolHoliday && (
                      <FeatureIcon $bg="#faf5ff" $color="#8b5cf6" title="Vacances scolaires"><HiSparkles size={12} /></FeatureIcon>
                    )}
                    {weatherScore < 0.3 && (
                      <FeatureIcon $bg="#dcfce7" $color="#22c55e" title="Beau temps"><HiSun size={12} /></FeatureIcon>
                    )}
                    {weatherScore > 0.6 && (
                      <FeatureIcon $bg="#dbeafe" $color="#3b82f6" title="Pluie"><HiCloud size={12} /></FeatureIcon>
                    )}
                  </FeatureIcons>
                </ForecastDay>
              );
            })}
          </ForecastGrid>
          
          {forecastData.length > 21 && (
            <p style={{ marginTop: "1rem", textAlign: "center", color: "var(--color-grey-500)", fontSize: "13px" }}>
              +{forecastData.length - 21} jours supplémentaires (voir vue Semaines)
            </p>
          )}
        </div>
      )}

      {/* Stats détaillées en bas */}
      <div style={{ marginTop: "1.5rem", padding: "1rem", background: "var(--color-grey-50)", borderRadius: "8px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "24px", justifyContent: "space-between" }}>
          <div>
            <strong>Total prévu (30j):</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "var(--color-brand-600)", marginLeft: "8px" }}>
              {totalBookings}
            </span>
          </div>
          <div>
            <strong>Revenus estimés:</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "#22c55e", marginLeft: "8px" }}>
              ${Math.round(totalRevenue).toLocaleString()}
            </span>
          </div>
          <div>
            <strong>Moyenne/jour:</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "var(--color-brand-600)", marginLeft: "8px" }}>
              {(totalBookings / forecastData.length).toFixed(1)}
            </span>
          </div>
          <div>
            <strong>Couverture validation:</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "#8b5cf6", marginLeft: "8px" }}>
              {Math.round(avgConfidence * 100)}%
            </span>
          </div>
          {metrics && (
            <>
              <div>
                <strong>MAE validation:</strong>{" "}
                <span style={{ fontFamily: "Sono", fontSize: "18px", color: "var(--color-brand-600)", marginLeft: "8px" }}>
                  {metrics.mae} rés./j
                </span>
              </div>
              <div>
                <strong>RMSE validation:</strong>{" "}
                <span style={{ fontFamily: "Sono", fontSize: "18px", color: "var(--color-brand-600)", marginLeft: "8px" }}>
                  {metrics.rmse} rés./j
                </span>
              </div>
              <div>
                <strong>Baseline naïve (MAE):</strong>{" "}
                <span style={{ fontFamily: "Sono", fontSize: "18px", color: "var(--color-grey-600)", marginLeft: "8px" }}>
                  {metrics.baselineMae} rés./j
                </span>
              </div>
            </>
          )}
          <div>
            <strong>Jours fériés:</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "#f59e0b", marginLeft: "8px" }}>
              {forecastData.filter(d => d.features?.isHoliday).length}
            </span>
          </div>
          <div>
            <strong>Vacances scolaires:</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "#8b5cf6", marginLeft: "8px" }}>
              {forecastData.filter(d => d.features?.isSchoolHoliday).length}
            </span>
          </div>
          <div>
            <strong>Jours pluvieux:</strong>{" "}
            <span style={{ fontFamily: "Sono", fontSize: "18px", color: "#3b82f6", marginLeft: "8px" }}>
              {forecastData.filter(d => (d.features?.weatherScore ?? 0) > 0.6).length}
            </span>
          </div>
        </div>
      </div>
    </StyledForecastChart>
  );
}

BookingForecastContent.propTypes = {
  bookings: PropTypes.arrayOf(
    PropTypes.shape({
      created_at: PropTypes.string,
      totalPrice: PropTypes.number,
    })
  ).isRequired,
};

// Charge explicitement 90 jours de réservations pour l'entraînement, quel que
// soit le filtre d'affichage du tableau de bord (7 / 30 / 90 jours).
function BookingForecast({ bookings }) {
  const since = useMemo(() => subDays(new Date(), 89).toISOString(), []);
  const {
    data: forecastBookings,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["bookings", "forecast-90"],
    queryFn: () => getBookingsAfterDate(since),
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <StyledForecastChart>
        <Heading as="h2">Prévision des réservations (30 jours)</Heading>
        <TrainingView>
          <h3>Chargement de l’historique sur 90 jours…</h3>
        </TrainingView>
      </StyledForecastChart>
    );
  }

  if (error) {
    return (
      <StyledForecastChart>
        <Heading as="h2">Prévision des réservations</Heading>
        <div style={{ padding: "2rem", textAlign: "center", color: "var(--color-red-600)" }}>
          <p>Historique 90 jours indisponible : {error.message}</p>
        </div>
      </StyledForecastChart>
    );
  }

  const trainingBookings = forecastBookings?.length ? forecastBookings : bookings;
  return <BookingForecastContent bookings={trainingBookings} />;
}

BookingForecast.propTypes = {
  bookings: PropTypes.arrayOf(
    PropTypes.shape({
      created_at: PropTypes.string.isRequired,
      totalPrice: PropTypes.number,
    })
  ).isRequired,
};

export default BookingForecast;