import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import * as tf from "@tensorflow/tfjs";
import {
  eachDayOfInterval,
  format,
  subDays,
  isSameDay,
  getDay,
  getMonth,
  addDays,
  startOfDay,
} from "date-fns";
import { useHolidays, buildHolidayFeatures } from "./useHolidays";
import {
  useWeatherForecast,
  useHistoricalWeather,
  processWeatherForModel,
} from "./useWeatherForecast";

const MODEL_KEY = "booking-forecast-model";
const MODEL_VERSION = "3.0"; // 3.0 : validation temporelle, métriques, tendance récursive

export function useBookingForecast(bookings, options = {}) {
  const {
    lookbackDays = 90,        // Jours d'historique pour entraînement
    forecastDays = 30,        // Jours de prévision
    retrainInterval = 24 * 60 * 60 * 1000, // Réentraîner toutes les 24h
    minBookingsForTraining = 10,
  } = options;

  const [model, setModel] = useState(null);
  const [forecastData, setForecastData] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [isTraining, setIsTraining] = useState(false);
  const [trainingProgress, setTrainingProgress] = useState(0);
  const [error, setError] = useState(null);
  const [lastTrained, setLastTrained] = useState(null);

  const modelRef = useRef(null);
  // Empêche deux entraînements simultanés / boucles de ré-entraînement
  const isTrainingRef = useRef(false);
  const lastRunSignature = useRef(null);

  // Hooks pour données externes
  const { data: holidays, isLoading: holidaysLoading } = useHolidays(bookings);
  const { data: weatherData, isLoading: weatherLoading } = useWeatherForecast(forecastDays);

  // Météo historique (archive Open-Meteo, disponible avec ~5 jours de délai).
  const historyStartDate = useMemo(
    () => subDays(startOfDay(new Date()), lookbackDays - 1),
    [lookbackDays]
  );
  const historyEndDate = useMemo(
    () => subDays(startOfDay(new Date()), 5),
    []
  );
  const { data: historicalWeather, isLoading: historicalWeatherLoading } =
    useHistoricalWeather(historyStartDate, historyEndDate);

  // Dates couvertes : historique d'entraînement + fenêtre de prévision.
  // Mémoïsées : sinon un nouveau tableau à chaque rendu relançait
  // l'entraînement en boucle (progression bloquée à 0 %).
  const trainingDates = useMemo(
    () =>
      eachDayOfInterval({
        start: subDays(startOfDay(new Date()), lookbackDays - 1),
        end: addDays(startOfDay(new Date()), forecastDays),
      }),
    [lookbackDays, forecastDays]
  );

  const holidayFeatures = useMemo(
    () => buildHolidayFeatures(trainingDates, holidays || []),
    [trainingDates, holidays]
  );

  // Préparer les données d'entraînement
  const prepareTrainingData = useCallback(() => {
    const endDate = startOfDay(new Date());
    const startDate = subDays(endDate, lookbackDays - 1);

    const dailyData = eachDayOfInterval({ start: startDate, end: endDate }).map((date, idx) => {
      const dayBookings = bookings.filter((booking) =>
        isSameDay(date, new Date(booking.created_at))
      ).length;

      return {
        date,
        bookings: dayBookings,
        dayOfWeek: getDay(date),
        month: getMonth(date),
        dayOfMonth: date.getDate(),
        // Features externes (seront mergées après)
        holidayFeatures: holidayFeatures[idx] || {},
      };
    });

    // Lissage mobile sur 3 jours
    const smoothed = dailyData.map((day, i) => {
      if (i < 1) return day;
      const window = dailyData.slice(Math.max(0, i - 2), i + 1);
      const avg = window.reduce((sum, d) => sum + d.bookings, 0) / window.length;
      return { ...day, bookings: Math.round(avg) };
    });

    return { dailyData: smoothed, startDate, endDate };
  }, [bookings, lookbackDays, holidayFeatures]);

  // Normaliser les données
  const normalizeData = useCallback((dailyData, weatherFeatures) => {
    const counts = dailyData.map((d) => d.bookings);
    const max = Math.max(...counts, 1);
    const min = Math.min(...counts);
    const range = max - min || 1;

    return {
      normalized: dailyData.map((d, i) => ({
        ...d,
        bookingsNorm: (d.bookings - min) / range,
        recentTrendNorm: 0,
        dayOfWeekNorm: d.dayOfWeek / 6,
        monthNorm: d.month / 11,
        dayOfMonthNorm: (d.dayOfMonth - 1) / 30,
        // Features externes normalisées 0-1
        isHoliday: d.holidayFeatures.isHoliday || 0,
        isHolidayEve: d.holidayFeatures.isHolidayEve || 0,
        isSchoolHoliday: d.holidayFeatures.isSchoolHoliday || 0,
        isWeekend: d.holidayFeatures.isWeekend || 0,
        tempMaxNorm: weatherFeatures[i]?.tempMaxNorm ?? 0.5,
        tempMinNorm: weatherFeatures[i]?.tempMinNorm ?? 0.5,
        precipNorm: weatherFeatures[i]?.precipNorm ?? 0,
        weatherScore: weatherFeatures[i]?.weatherScore ?? 0.5,
      })),
      min,
      max,
      range,
    };
  }, []);

  // Construire le modèle TensorFlow
  const buildModel = useCallback(() => {
    const model = tf.sequential();

    // Input: 12 features (temporelles + externes)
    model.add(tf.layers.dense({
      inputShape: [12],
      units: 64,
      activation: "relu",
      kernelInitializer: "heNormal",
    }));
    model.add(tf.layers.batchNormalization());
    model.add(tf.layers.dropout({ rate: 0.2 }));

    model.add(tf.layers.dense({ units: 32, activation: "relu" }));
    model.add(tf.layers.dropout({ rate: 0.15 }));

    model.add(tf.layers.dense({ units: 16, activation: "relu" }));
    model.add(tf.layers.dense({ units: 1, activation: "linear" })); // Linear pour régression

    model.compile({
      optimizer: tf.train.adam(0.001),
      loss: "meanSquaredError",
      metrics: ["mae"],
    });

    return model;
  }, []);

  // Construire la matrice de features (12 colonnes) à partir de la série normalisée
  const buildFeatureRows = useCallback((series) => {
    return series.map((d, i, arr) => {
      const recent = arr.slice(Math.max(0, i - 6), i + 1);
      const recentTrend =
        recent.reduce((sum, x) => sum + x.bookingsNorm, 0) / recent.length;

      return [
        d.dayOfWeekNorm,
        d.monthNorm,
        d.dayOfMonthNorm,
        d.isHoliday,
        d.isHolidayEve,
        d.isSchoolHoliday,
        d.isWeekend,
        d.tempMaxNorm,
        d.tempMinNorm,
        d.precipNorm,
        d.weatherScore,
        recentTrend,
      ];
    });
  }, []);

  // Entraîner le modèle
  const trainModel = useCallback(async (normalizedData, fingerprint) => {
    // Un seul entraînement à la fois
    if (isTrainingRef.current) return { model: modelRef.current, metrics: null };

    isTrainingRef.current = true;
    setIsTraining(true);
    setTrainingProgress(0);
    setError(null);

    let trainInputTensor = null;
    let trainOutputTensor = null;
    let valInputTensor = null;
    let valOutputTensor = null;
    let modelToUse = null;

    try {
      // Initialiser le backend TF.js (WebGL si dispo, sinon CPU)
      await tf.ready();

      // Vérifier si on peut réutiliser un modèle existant
      const cachedMeta = localStorage.getItem(`${MODEL_KEY}-meta`);
      let shouldRetrain = true;
      let cachedMetrics = null;

      if (cachedMeta) {
        try {
          const meta = JSON.parse(cachedMeta);
          const age = Date.now() - meta.timestamp;
          if (
            age < retrainInterval &&
            meta.version === MODEL_VERSION &&
            meta.bookingsCount === bookings.length &&
            meta.fingerprint === fingerprint
          ) {
            modelToUse = await tf.loadLayersModel(`localstorage://${MODEL_KEY}`);
            // Un modèle rechargé n'a plus d'optimiseur : il DOIT être
            // recompilé avant tout appel à fit().
            modelToUse.compile({
              optimizer: tf.train.adam(0.001),
              loss: "meanSquaredError",
              metrics: ["mae"],
            });
            shouldRetrain = false;
            cachedMetrics = meta.metrics ?? null;
            setMetrics(cachedMetrics);
            setTrainingProgress(85);
            console.log("Modèle chargé depuis localStorage");
          }
        } catch (cacheError) {
          console.warn("Échec chargement modèle cache, réentraînement...", cacheError?.message);
          modelToUse = null;
        }
      }

      if (!modelToUse) {
        modelToUse = buildModel();
      }

      const series = normalizedData.normalized;
      const inputs = buildFeatureRows(series);
      const outputs = series.map((d) => d.bookingsNorm);
      const { range } = normalizedData;

      // Découpage chronologique : 85 % entraînement / 15 % validation (sans mélange)
      const total = inputs.length;
      const splitIndex = Math.max(1, Math.floor(total * 0.85));
      const trainInputs = inputs.slice(0, splitIndex);
      const trainOutputs = outputs.slice(0, splitIndex);
      const valInputs = inputs.slice(splitIndex);
      const valOutputs = outputs.slice(splitIndex);
      const hasValidation = valInputs.length > 0;

      trainInputTensor = tf.tensor2d(trainInputs);
      trainOutputTensor = tf.tensor2d(trainOutputs, [trainOutputs.length, 1]);
      if (hasValidation) {
        valInputTensor = tf.tensor2d(valInputs);
        valOutputTensor = tf.tensor2d(valOutputs, [valOutputs.length, 1]);
      }

      const epochs = shouldRetrain ? 150 : 40;
      const startedAt = Date.now();

      const history = await modelToUse.fit(trainInputTensor, trainOutputTensor, {
        epochs,
        batchSize: 16,
        shuffle: false,
        validationData: hasValidation
          ? [valInputTensor, valOutputTensor]
          : undefined,
        callbacks: {
          onEpochEnd: (epoch, logs) => {
            const progress = Math.round(((epoch + 1) / epochs) * 85);
            setTrainingProgress(Math.min(progress, 85));
            if (epoch % 25 === 0) {
              console.log(
                `Epoch ${epoch + 1}/${epochs}: loss=${logs.loss?.toFixed(4)}, val_loss=${logs.val_loss?.toFixed(4) ?? "n/a"}`
              );
            }
          },
        },
      });

      // Métriques de validation exprimées en réservations / jour
      let computedMetrics = cachedMetrics;
      if (shouldRetrain) {
        const validationActual = hasValidation
          ? valOutputs
          : outputs.slice(-1);
        let residuals = [0];
        let baselineErrors = [0];

        if (hasValidation) {
          const predTensor = modelToUse.predict(valInputTensor);
          const predData = await predTensor.data();
          predTensor.dispose();
          residuals = validationActual.map((actual, i) => predData[i] - actual);
          baselineErrors = validationActual.map((actual, i) => {
            const globalIndex = splitIndex + i;
            const previous = outputs[Math.max(0, globalIndex - 1)];
            return previous - actual;
          });
        }

        const mean = (values) =>
          values.length ? values.reduce((s, v) => s + v, 0) / values.length : 0;
        const rms = (values) =>
          Math.sqrt(mean(values.map((v) => v * v)));

        const mae = mean(residuals.map(Math.abs)) * range;
        const rmse = rms(residuals) * range;
        const baselineMae = mean(baselineErrors.map(Math.abs)) * range;
        const sigma = Math.max(rmse, 1e-6);
        const coverage = residuals.length
          ? residuals.filter((r) => Math.abs(r * range) <= 1.96 * sigma).length /
            residuals.length
          : 0;

        computedMetrics = {
          mae: Number(mae.toFixed(2)),
          rmse: Number(rmse.toFixed(2)),
          baselineMae: Number(baselineMae.toFixed(2)),
          sigma: Number(sigma.toFixed(2)),
          coverage: Number(coverage.toFixed(2)),
          validationDays: validationActual.length,
        };
      }

      const finalLoss = history.history.loss[history.history.loss.length - 1];
      const finalValLoss = history.history.val_loss?.length
        ? history.history.val_loss[history.history.val_loss.length - 1]
        : null;

      // Sauvegarder le modèle dans localStorage
      await modelToUse.save(`localstorage://${MODEL_KEY}`);

      localStorage.setItem(
        `${MODEL_KEY}-meta`,
        JSON.stringify({
          version: MODEL_VERSION,
          timestamp: Date.now(),
          bookingsCount: bookings.length,
          fingerprint,
          finalLoss,
          finalValLoss,
          metrics: computedMetrics,
        })
      );

      modelRef.current = modelToUse;
      setModel(modelToUse);
      setMetrics(computedMetrics);
      setLastTrained(new Date());
      setTrainingProgress(90);
      console.log(
        `Entraînement terminé en ${Math.round((Date.now() - startedAt) / 1000)}s`,
        computedMetrics
      );

      return { model: modelToUse, metrics: computedMetrics };
    } catch (err) {
      console.error("Erreur entraînement:", err);
      setError(err.message);
      setTrainingProgress(0);

      // Cache inutilisable (modèle corrompu / incompatible) : on le purge
      localStorage.removeItem(`${MODEL_KEY}-meta`);
      try {
        await tf.io.removeModel(`localstorage://${MODEL_KEY}`);
      } catch {
        // le modèle n'existait pas : rien à supprimer
      }

      if (modelToUse && !modelRef.current) {
        modelToUse.dispose();
        modelToUse = null;
      }

      throw err;
    } finally {
      trainInputTensor?.dispose();
      trainOutputTensor?.dispose();
      valInputTensor?.dispose();
      valOutputTensor?.dispose();
      isTrainingRef.current = false;
      setIsTraining(false);
    }
  }, [bookings.length, buildModel, buildFeatureRows, retrainInterval]);

  // Générer les prévisions (tendance récente mise à jour récursivement)
  const generateForecast = useCallback(async (trainedModel, normalizedData, min, max, range, computedMetrics) => {
    const dailySeries = normalizedData?.dailyData ?? [];
    const series = normalizedData?.normalized ?? [];

    if (!dailySeries.length || !series.length) {
      throw new Error("Données d'historique insuffisantes pour générer les prévisions");
    }

    const forecastDates = eachDayOfInterval({
      start: addDays(dailySeries[dailySeries.length - 1].date, 1),
      end: addDays(dailySeries[dailySeries.length - 1].date, forecastDays),
    });

    // Features météo pour les jours de prévision
    const futureWeatherFeatures = processWeatherForModel(
      { daily: weatherData?.daily },
      forecastDates
    );

    const sigma = computedMetrics?.sigma ?? 0.5;
    const coverage = computedMetrics?.coverage ?? 0.5;

    // Fenêtre glissante normalisée : initialisée sur les 7 derniers jours
    // observés, puis enrichie récursivement avec chaque prédiction.
    const trendWindow = series.slice(-7).map((d) => d.bookingsNorm);
    if (!trendWindow.length) trendWindow.push(0);

    const forecasts = [];
    let previousForecast = null;

    for (let i = 0; i < forecastDates.length; i += 1) {
      const date = forecastDates[i];
      const holidayFeat = holidayFeatures[dailySeries.length + i] || {};
      const weatherFeat = futureWeatherFeatures[i] ?? {
        tempMaxNorm: 0.5,
        tempMinNorm: 0.5,
        precipNorm: 0,
        weatherScore: 0.5,
      };

      const recentTrend =
        trendWindow.reduce((sum, value) => sum + value, 0) / trendWindow.length;

      const input = tf.tensor2d([[
        getDay(date) / 6,
        getMonth(date) / 11,
        (date.getDate() - 1) / 30,
        holidayFeat.isHoliday || 0,
        holidayFeat.isHolidayEve || 0,
        holidayFeat.isSchoolHoliday || 0,
        holidayFeat.isWeekend || 0,
        weatherFeat.tempMaxNorm,
        weatherFeat.tempMinNorm,
        weatherFeat.precipNorm,
        weatherFeat.weatherScore,
        recentTrend,
      ]]);

      const outTensor = trainedModel.predict(input);
      const pred = await outTensor.data();
      outTensor.dispose();
      const rawPrediction = Math.max(0, Math.min(1, pred?.[0] ?? 0));
      input.dispose();

      // Mise à jour récursive de la tendance avec la prédiction normalisée
      trendWindow.push(rawPrediction);
      if (trendWindow.length > 7) trendWindow.shift();

      const denorm = rawPrediction * range + min;
      const roundedForecast = Math.max(0, Math.round(denorm));

      // Intervalle de prédiction dérivé des résidus de validation, élargi
      // progressivement avec l'horizon (hypothèse de marche aléatoire).
      const horizonFactor = Math.sqrt(1 + i / Math.max(forecastDays, 1));
      const halfWidth = 1.96 * sigma * horizonFactor;
      const lowerBound = Math.max(0, Math.round(roundedForecast - halfWidth));
      const upperBound = Math.round(roundedForecast + halfWidth);

      let trend = "neutral";
      if (previousForecast !== null) {
        if (roundedForecast > previousForecast) trend = "up";
        else if (roundedForecast < previousForecast) trend = "down";
      }
      previousForecast = roundedForecast;

      forecasts.push({
        date,
        label: format(date, "MMM dd"),
        forecast: roundedForecast,
        lowerBound,
        upperBound,
        confidence: coverage,
        trend,
        features: {
          isHoliday: holidayFeat.isHoliday,
          isSchoolHoliday: holidayFeat.isSchoolHoliday,
          weatherScore: futureWeatherFeatures[i]?.weatherScore ?? 0.5,
          tempMax: Math.round((futureWeatherFeatures[i]?.tempMaxNorm ?? 0.5) * 50 - 10),
          precip: Math.round((futureWeatherFeatures[i]?.precipNorm ?? 0) * 50),
        },
      });
    }

    setForecastData(forecasts);
    setTrainingProgress(100);
  }, [forecastDays, holidayFeatures, weatherData]);

  // Pipeline principal
  const runForecast = useCallback(async () => {
    if (bookings.length < minBookingsForTraining) {
      setError("Pas assez de données d'historique pour l'entraînement");
      return;
    }

    if (isTrainingRef.current) return;

    try {
      const { dailyData } = prepareTrainingData();

      // Météo historique : archive Open-Meteo si disponible, sinon valeurs neutres
      const historicalDates = dailyData.map((d) => d.date);
      const historicalWeatherFeatures = processWeatherForModel(
        { daily: historicalWeather?.daily },
        historicalDates
      );

      const normalized = normalizeData(dailyData, historicalWeatherFeatures);
      const fingerprint = dailyData.map((d) => d.bookings).join("|");

      const { model: trainedModel, metrics: computedMetrics } = await trainModel(
        { ...normalized, dailyData },
        fingerprint
      );
      if (!trainedModel) return;

      await generateForecast(
        trainedModel,
        { dailyData, normalized: normalized.normalized },
        normalized.min,
        normalized.max,
        normalized.range,
        computedMetrics
      );
    } catch (err) {
      console.error("Erreur pipeline prévision:", err);
      setError(err.message);
    }
  }, [
    bookings.length,
    minBookingsForTraining,
    prepareTrainingData,
    normalizeData,
    trainModel,
    generateForecast,
    historicalWeather,
  ]);

  // Si les APIs externes traînent (réseau bloqué), on lance quand même
  // l'entraînement après 10 s : la météo/les fériés ont des valeurs par défaut.
  const [externalTimeout, setExternalTimeout] = useState(false);
  useEffect(() => {
    if (!holidaysLoading && !weatherLoading && !historicalWeatherLoading) return undefined;
    const timer = setTimeout(() => setExternalTimeout(true), 10000);
    return () => clearTimeout(timer);
  }, [holidaysLoading, weatherLoading, historicalWeatherLoading]);

  // Signature : ne relance l'entraînement que si les données changent
  const dataSignature = `${bookings.length}|${forecastDays}|${MODEL_VERSION}|${bookings
    .slice(0, 50)
    .map((b) => b.created_at)
    .join(",")}`;

  useEffect(() => {
    if ((holidaysLoading || weatherLoading || historicalWeatherLoading) && !externalTimeout) {
      return;
    }

    if (lastRunSignature.current === dataSignature) return;
    lastRunSignature.current = dataSignature;

    runForecast();
  }, [
    dataSignature,
    holidaysLoading,
    weatherLoading,
    historicalWeatherLoading,
    externalTimeout,
    runForecast,
  ]);

  // Libérer le modèle au démontage uniquement
  useEffect(() => {
    const modelAtUnmount = modelRef;
    return () => {
      modelAtUnmount.current?.dispose();
    };
  }, []);

  return {
    forecastData,
    metrics,
    isTraining,
    trainingProgress,
    error,
    lastTrained,
    model,
    isLoadingExternal:
      (holidaysLoading || weatherLoading || historicalWeatherLoading) && !externalTimeout,
    isReady: forecastData.length > 0 && !isTraining,
    retrain: () => {
      lastRunSignature.current = null;
      return runForecast();
    },
  };
}
