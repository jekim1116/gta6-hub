// Runs against dist/ built from units/. Uses the locally installed Google Chrome (no browser download).
const {defineConfig}=require('@playwright/test');
module.exports=defineConfig({
  testDir:'./specs',
  timeout:60000,
  workers:2,  // 49+ tests each start Chrome; more workers time out on a loaded machine
  fullyParallel:true,
  reporter:[['list']],
  use:{baseURL:'http://localhost:8093',channel:'chrome',headless:true,acceptDownloads:true},
  webServer:{
    command:'python3 ../../tools/build.py && python3 -m http.server 8093 --directory ../../dist',
    url:'http://localhost:8093/',
    reuseExistingServer:false,
    timeout:60000,
  workers:2,  // 49+ tests each start Chrome; more workers time out on a loaded machine
  },
});
