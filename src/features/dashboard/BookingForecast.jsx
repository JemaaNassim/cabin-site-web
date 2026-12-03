import { useState, useEffect } from "react";
import PropTypes from "prop-types";
import * as tf from "@tensorflow/tfjs";
import {
  eachDayOfInterval,
  format,
  subDays,
  isSameDay,
  getDay,
  getMonth,
  addDays,
} from "date-fns";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useDarkMode } from "../../context/DarkModeContext";
import styled from "styled-components";
import DashboardBox from "./DashboardBox";
import Heading from "../../ui/Heading";

const StyledForecastChart = styled(DashboardBox)`
  grid-column: 1 / -1;

  & .recharts-cartesian-grid-horizontal line,
  & .recharts-cartesian-grid-vertical line {
    stroke: var(--color-grey-300);
  }
`;

const BookingForecast = ({ bookings }) => {
  const { isDarkMode } = useDarkMode();
  const [model, setModel] = useState(null);
  const [forecastData, setForecastData] = useState([]);
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(0);

  const prepareData = () => {
    const endDate = new Date();
    const startDate = subDays(endDate, 7);

    let dailyData = eachDayOfInterval({
      start: startDate,
      end: endDate,
    }).map((date) => {
      const dayBookings = bookings.filter((booking) =>
        isSameDay(date, new Date(booking.created_at))
      ).length;

      return {
        date,
        bookings: dayBookings,
        dayOfWeek: getDay(date),
        month: getMonth(date),
        dayOfMonth: date.getDate(),
      };
    });

    dailyData = dailyData.map((day, i) => {
      if (i < 2) return day;
      const window = dailyData.slice(Math.max(0, i - 3), i + 1);
      const avg =
        window.reduce((sum, d) => sum + d.bookings, 0) / window.length;
      return {
        ...day,
        bookings: Math.round(avg),
      };
    });

    return dailyData;
  };

  const normalizeData = (data) => {
    const bookings = data.map((d) => d.bookings);
    const max = Math.max(...bookings);
    const min = Math.min(...bookings);
    const range = max - min || 1;

    return {
      normalized: data.map((d) => ({
        ...d,
        bookingsNorm: (d.bookings - min) / range,
        dayOfWeekNorm: d.dayOfWeek / 6,
        monthNorm: d.month / 11,
        dayOfMonthNorm: (d.dayOfMonth - 1) / 30,
      })),
      min,
      max,
    };
  };

  const trainModel = async (normalizedData) => {
    setIsTraining(true);

    const model = tf.sequential();
    model.add(
      tf.layers.dense({
        inputShape: [3],
        units: 128,
        activation: "relu",
        kernelInitializer: "leCunNormal",
      })
    );
    model.add(tf.layers.dropout({ rate: 0.2 }));
    model.add(tf.layers.dense({ units: 64, activation: "relu" }));
    model.add(tf.layers.dense({ units: 1, activation: "relu" }));

    model.compile({
      optimizer: tf.train.adam(0.01),
      loss: "meanSquaredError",
      metrics: ["mae"],
    });

    const inputs = normalizedData.map((d) => [
      d.dayOfWeekNorm,
      d.monthNorm,
      d.dayOfMonthNorm,
    ]);
    const outputs = normalizedData.map((d) => d.bookingsNorm);

    const [inputTensor, outputTensor] = [
      tf.tensor2d(inputs),
      tf.tensor2d(outputs, [outputs.length, 1]),
    ];

    await model.fit(inputTensor, outputTensor, {
      epochs: 150,
      batchSize: 32,
      validationSplit: 0.2,
      callbacks: {
        onEpochEnd: (epoch, logs) => {
          setTrainingProgress(Math.round((epoch / 150) * 100));
          console.log(`Epoch ${epoch}: loss = ${logs.loss}`);
        },
      },
    });

    setModel(model);
    setIsTraining(false);
    return model;
  };

  const generateForecast = async (model, normalizedData, min, max) => {
    const forecastDays = 30;
    const lastDate = new Date(normalizedData[normalizedData.length - 1].date);

    const forecastDates = eachDayOfInterval({
      start: addDays(lastDate, 1),
      end: addDays(lastDate, forecastDays),
    });

    const forecasts = await Promise.all(
      forecastDates.map(async (date) => {
        const input = tf.tensor2d([
          [getDay(date) / 6, getMonth(date) / 11, (date.getDate() - 1) / 30],
        ]);

        const pred = await model.predict(input).data();
        const denorm = pred[0] * (max - min) + min;

        const roundedForecast = Math.round(denorm);

        return {
          date,
          label: format(date, "MMM dd"),
          forecast: roundedForecast,
        };
      })
    );

    setForecastData(forecasts);
  };

  useEffect(() => {
    const runForecast = async () => {
      try {
        const rawData = prepareData();
        const { normalized, min, max } = normalizeData(rawData);
        const trainedModel = await trainModel(normalized);
        await generateForecast(trainedModel, normalized, min, max);
      } catch (error) {
        console.error("Forecast error:", error);
        setIsTraining(false);
      }
    };

    runForecast();

    return () => model?.dispose();
  }, [bookings]);

  const colors = isDarkMode
    ? {
        forecast: { stroke: "#f59e0b", fill: "#f59e0b" },
        text: "#e5e7eb",
        background: "#18212f",
      }
    : {
        forecast: { stroke: "#d97706", fill: "#fef3c7" },
        text: "#374151",
        background: "#fff",
      };

  return (
    <StyledForecastChart>
      <Heading as="h2">Prévision des réservations (30 jours)</Heading>

      {isTraining ? (
        <div style={{ padding: "2rem", textAlign: "center" }}>
          <h3>Entraînement du modèle en cours...</h3>
          <progress
            value={trainingProgress}
            max="100"
            style={{ width: "100%" }}
          />
          <p>{trainingProgress}% complété</p>
        </div>
      ) : (
        <>
          <ResponsiveContainer height={300} width="100%">
            <AreaChart data={forecastData}>
              <XAxis
                dataKey="label"
                tick={{ fill: colors.text }}
                tickLine={{ stroke: colors.text }}
              />
              <YAxis
                tick={{ fill: colors.text }}
                tickLine={{ stroke: colors.text }}
              />
              <CartesianGrid strokeDasharray="4" />
              <Tooltip
                contentStyle={{ backgroundColor: colors.background }}
                formatter={(value) => [`${value} réservations`, "Prévision"]}
              />
              <Area
                dataKey="forecast"
                type="monotone"
                stroke={colors.forecast.stroke}
                fill={colors.forecast.fill}
                strokeWidth={2}
                name="Prévision"
              />
            </AreaChart>
          </ResponsiveContainer>

          <div style={{ padding: "1rem" }}>
            <h4>Détails des prévisions :</h4>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "1rem" }}>
              {forecastData.slice(0, 14).map((day, i) => {
                let backgroundColor, textColor, borderColor;

                if (day.forecast > 1) {
                  backgroundColor = isDarkMode ? "#14532d" : "#bbf7d0";
                  textColor = isDarkMode ? "#f0fdf4" : "#166534";
                  borderColor = isDarkMode ? "#4ade80" : "#22c55e";
                } else if (day.forecast > 0) {
                  backgroundColor = isDarkMode ? "#713f12" : "#fef08a";
                  textColor = isDarkMode ? "#fef9c3" : "#854d0e";
                  borderColor = isDarkMode ? "#facc15" : "#ca8a04";
                } else {
                  backgroundColor = isDarkMode ? "#334155" : "#f1f5f9";
                  textColor = "inherit";
                  borderColor = "transparent";
                }

                return (
                  <div
                    key={i}
                    style={{
                      background: backgroundColor,
                      color: textColor,
                      padding: "0.5rem 1rem",
                      borderRadius: "0.5rem",
                      border: `1px solid ${borderColor}`,
                      fontWeight: day.forecast > 0 ? "600" : "normal",
                    }}
                  >
                    <strong>{day.label}</strong>: {day.forecast} réservations
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </StyledForecastChart>
  );
};

BookingForecast.propTypes = {
  bookings: PropTypes.arrayOf(
    PropTypes.shape({
      created_at: PropTypes.string.isRequired,
      totalPrice: PropTypes.number.isRequired,
    })
  ).isRequired,
};

export default BookingForecast;
