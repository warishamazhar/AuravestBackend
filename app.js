require('dotenv').config({path:'./.env'});
const createError = require('http-errors');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const cors = require('cors');


const indexRouter = require('./routes/index.routes');

require("./utils/config.db")();
require("./utils/admin.autoregister").AdminRegisterAuto();
require("./utils/levelIncome.calculation");
// require("./utils/dailyCron");
require("./cron/roi.cron")
// require("./cron/daily.cron")
// require("./data");

const app = express();

// view engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.use(cors({credentials:true,methods:['GET','POST','PUT','DELETE'],origin:true,allowedHeaders: ['Content-Type', 'Authorization']}));
app.use(logger('dev'));
app.use(express.json({limit:'50mb'}));
app.use(express.urlencoded({ extended: true,limit:'50mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use(session({name: "ico",secret:process.env.SESSION_SECRET, resave: false, saveUninitialized: true,cookie:{httpOnly:true,secure:false,maxAge:1 * 24 * 60 * 60 * 1000},store:MongoStore.create({mongoUrl:process.env.DATABASE_URL,autoRemove:'disabled'})}));

app.use('/api', indexRouter);

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  next();
});
app.use((req, res, next) => {
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});
app.use((req, res, next) => {
  res.setHeader('Content-Type', 'application/json');
  next();
});


// catch 404 and forward to error handler
app.use(function(req, res, next) {
  next(createError(404));
});

// error handler
app.use(function(err, req, res, next) {
  // set locals, only providing error in development
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};

  // render the error page
  res.status(err.status || 500);
  res.render('error');
});

module.exports = app;
