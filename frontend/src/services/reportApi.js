import api from './api';
import { createReportService } from './reportService';

export const reportService = createReportService(api);
