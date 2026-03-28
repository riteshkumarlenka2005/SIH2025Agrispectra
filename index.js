const express=require('express');   
const app=express();
const path=require('path');

const port=3000;
app.listen(port,()=>{
    console.log("Server Listening on port: "+port);
})



app.set("view engine",'ejs');      
app.set('views',path.join(__dirname,"/views"));  


app.use(express.static("public")); 

app.get("/",(req,res)=>{
    res.render("home.ejs");
})

app.get("/map-polygon",(req,res)=>{
    res.render("map.ejs")
})





