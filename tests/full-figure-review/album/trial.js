      // Inside the settings player's clock, in the offline album only.
      reviewRun=()=>{last=performance.now();run(.15)};
      reviewInput=code=>{
        if(!['KeyG','Space','mouse'].includes(code))return;
        const mouse=code==='mouse';
        const press=down=>mouse?hooks.mouseButton(down):hooks.key(code,down,false);
        // Deliver the input to the current pose. Starting a new demo here
        // would put the animal back on its feet before the strike arrives.
        pendingMotion=null;
        // After a finished demo the player can empty the queue while its
        // cursor still points past the end. Keep releases reachable at idle.
        if(step){sequence.splice(0,step);step=0;}
        press(true);
        // Release on the same clock as the animation, even when paused.
        const end=elapsed+(mouse?1.45:code==='Space'?.16:.09);
        let next=0;
        while(next<sequence.length && sequence[next][0]<=end)next++;
        sequence.splice(next,0,[end,()=>press(false)]);
        run(mouse?2.45:1.9);
        if(!reviewRate){reviewStep++;reviewRun();}
      };
