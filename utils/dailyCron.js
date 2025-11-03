const cron = require('node-cron');
const { tradingNodeCron, matchingNodeCron, globalNodeCron, rewardNodeCron } = require('./levelIncome.calculation');


cron.schedule('* * * * *',async () => { 
    
    console.log('Trading Node Cron Job Executed');
    await tradingNodeCron();
    // await globalNodeCron();
    // await rewardNodeCron();
    console.log('Global Node Cron Job Executed');
});
cron.schedule('0 0 1 * *', async()=>{
    await matchingNodeCron();
    console.log('Matching Node Cron Job Executed');
});
