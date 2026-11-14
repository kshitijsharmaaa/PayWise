import api from './api';
import { createPayrollService } from './payrollService';

export const payrollService = createPayrollService(api);
