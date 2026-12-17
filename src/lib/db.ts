import mysql from 'mysql2/promise';
import { config } from '../config';

export const pool = mysql.createPool({ uri: config.mysqlUrl, connectionLimit: 10, namedPlaceholders: true });
