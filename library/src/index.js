import ChartContainer from './ChartContainer';
import XAxis from './axisComponents/XAxis';
import YAxis from './axisComponents/YAxis';
import Legend from './axisComponents/Legend';
import Line from './plotComponents/Line';
import Bar from './plotComponents/Bar';
import BoxPlot from './plotComponents/BoxPlot';
import Matrix from './plotComponents/Matrix';
import Heatmap from './plotComponents/Heatmap';
import ContourGrid from './plotComponents/ContourGrid';
import WindBarbs from './plotComponents/WindBarbs';
import {
  HoverPointProvider,
  useHoverPointController,
} from './context/HoverPointProvider';
import {
  useChartController,
  useChartZoomState,
  useChartReadoutState,
} from './hooks/useChartController';
import { dataVizColors } from './utilities/defaultOptions';

import './styles.css';

export {
  ChartContainer,
  XAxis,
  YAxis,
  Legend,
  Line,
  Bar,
  BoxPlot,
  Matrix,
  Heatmap,
  ContourGrid,
  WindBarbs,
  HoverPointProvider,
  useHoverPointController,
  useChartController,
  useChartZoomState,
  useChartReadoutState,
  dataVizColors,
};

// export our D3 formating functions
export * from './utilities/tickFormat';
